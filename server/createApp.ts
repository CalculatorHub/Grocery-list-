import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  if (fs.existsSync('.env')) {
    dotenv.config({ override: true });
  } else {
    dotenv.config();
  }
}
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  checkRateLimit,
  checkRateLimitAsync,
  compareSemver,
  constantTimeEqual,
  encryptVaultSecret,
  generateOpaqueToken,
  getAdminEmail,
  getAdminEnvDiagnostics,
  getConfiguredAdminMfaKey,
  getConfiguredAdminPassword,
  getConfiguredAdminPasswordHash,
  getConfiguredAdminPin,
  getConfiguredAdminPinHash,
  getConfiguredAdminPinSalt,
  hashPasswordBcrypt,
  hashSecret,
  hashToken,
  isSessionSecretFromEnv,
  isValidSemver,
  isValidSha256,
  maskIpAddress,
  maskSecretValue,
  normalizeEmail,
  sanitizeAvatarUrl,
  sanitizeText,
  signStatelessToken,
  validateHttpsUrl,
  validateStrongPassword,
  verifyPasswordBcrypt,
  verifySecret,
  verifyStatelessToken,
} from './security.ts';
import {
  appendAdminAudit,
  appendLoginActivity,
  appendSecurityEvent,
  appendUserActivity,
  type BroadcastNotificationType,
  CLIENT_APP_VERSION,
  type DatabaseState,
  type DeviceTypeLabel,
  ensureDbLoaded,
  flushPendingDbSave,
  getDbStorageMode,
  type InstallStatusLabel,
  loadDb,
  type NotificationPrefs,
  pruneExpiredState,
  readAuthoritativeVersionMeta,
  saveDb,
  type ServerSession,
  type ServerUser,
  type StoredGroceryItem,
  type UserAccountStatus,
  type UserActivityEntry,
  type UserActivityType,
  type UserDeviceDetails,
} from './store.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'mg_sid';
const ADMIN_SESSION_COOKIE_NAME = 'mg_admin_sid';
const ADMIN_PIN_CHALLENGE_COOKIE = 'mg_admin_pin_ch';
const ADMIN_LOCKOUT_COOKIE = 'mg_admin_lock';
const ADMIN_PIN_TOKEN_PREFIX = 'mgch1';
const ADMIN_SESSION_TOKEN_PREFIX = 'mgadm1';
const USER_SESSION_TOKEN_PREFIX = 'mgusr1';
const ADMIN_LOCK_TOKEN_PREFIX = 'mglk1';
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const REMEMBER_ME_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h max
const ADMIN_LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const ADMIN_LOCKOUT_MAX_ATTEMPTS = 5;
const ADMIN_PIN_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface StatelessUserSessionPayload extends Record<string, unknown> {
  jti: string;
  sub: string;
  role: 'user';
  email: string;
  name: string;
  sv: number;
  lm: string;
  rem: boolean;
  ver: string;
  cr: string;
  ll: string;
  iat: number;
  act: number;
  exp: number;
}

interface StatelessAdminChallengePayload extends Record<string, unknown> {
  jti: string;
  email: string;
  iat: number;
  exp: number;
}

interface StatelessAdminSessionPayload extends Record<string, unknown> {
  jti: string;
  sub: string;
  role: 'admin';
  email: string;
  sv: number;
  iat: number;
  act: number;
  exp: number;
}

interface StatelessAdminLockPayload extends Record<string, unknown> {
  fails: number;
  win: number;
  lock: number;
}

interface AuthenticatedContext {
  role: 'user' | 'admin';
  user: ServerUser | null;
  adminId: string;
  actorEmail: string;
  actorName: string;
  session: ServerSession;
  rawToken: string;
}

interface AuthedRequest extends Request {
  authCtx?: AuthenticatedContext;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function getCookieNameForRole(role: 'user' | 'admin'): string {
  return role === 'admin' ? ADMIN_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME;
}

function extractRawToken(req: Request, role: 'user' | 'admin' = 'user'): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[getCookieNameForRole(role)] || '';
}

function isHttpsRequest(req: Request): boolean {
  const rawFwd = req.headers['x-forwarded-proto'];
  const forwarded = Array.isArray(rawFwd) ? rawFwd[0] : rawFwd;
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure || req.protocol === 'https';
}

function shouldUseCrossSiteCookie(req: Request): boolean {
  const secFetchSite =
    typeof req.headers['sec-fetch-site'] === 'string'
      ? req.headers['sec-fetch-site'].toLowerCase()
      : '';
  if (secFetchSite === 'cross-site') return true;
  const rawHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'] || req.headers.host || '';
  const host = String(rawHost).split(',')[0].trim().toLowerCase().split(':')[0];
  // Embedded AI Studio preview iframes require SameSite=None; Partitioned
  if (host.endsWith('.run.app')) return true;
  return false;
}

function setHttpOnlyCookie(
  req: Request,
  res: Response,
  cookieName: string,
  value: string,
  maxAgeSec: number
): void {
  const secure = isHttpsRequest(req);
  const clampedMaxAge = Math.max(0, Math.floor(maxAgeSec));
  const expiresUtc =
    clampedMaxAge === 0
      ? 'Thu, 01 Jan 1970 00:00:00 GMT'
      : new Date(Date.now() + clampedMaxAge * 1000).toUTCString();
  const parts = [
    `${cookieName}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${clampedMaxAge}`,
    `Expires=${expiresUtc}`,
  ];
  if (secure) {
    parts.push('Secure');
    if (shouldUseCrossSiteCookie(req)) {
      parts.push('SameSite=None', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  ttlMs: number,
  role: 'user' | 'admin' = 'user'
): void {
  setHttpOnlyCookie(
    req,
    res,
    getCookieNameForRole(role),
    token,
    Math.max(60, Math.floor(ttlMs / 1000))
  );
}

function clearSessionCookie(
  req: Request,
  res: Response,
  role: 'user' | 'admin' = 'user'
): void {
  setHttpOnlyCookie(req, res, getCookieNameForRole(role), '', 0);
}

function computeDeterministicAdminId(email: string): string {
  const digest = crypto.createHash('sha256').update(email.toLowerCase()).digest('hex');
  return `ADM-${digest.slice(0, 8).toUpperCase()}`;
}

function ensureAdminAccountHydrated(db: DatabaseState, email: string, preferredId?: string) {
  const nowIso = new Date().toISOString();
  if (!db.adminAccount) {
    const envPw = getConfiguredAdminPassword();
    const envPwHash = getConfiguredAdminPasswordHash();
    db.adminAccount = {
      id: preferredId || computeDeterministicAdminId(email),
      name: 'Primary Administrator',
      email,
      passwordHash: envPwHash || hashPasswordBcrypt(envPw || generateOpaqueToken()),
      passkeyHash: '',
      passkeySalt: '',
      mfaEnabled: true,
      sessionVersion: 1,
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };
  }
  return db.adminAccount;
}

function resolveAdminSessionFromToken(
  db: DatabaseState,
  rawToken: string
): {
  valid: boolean;
  reason?: 'expired_idle' | 'invalid' | 'revoked';
  admin: NonNullable<DatabaseState['adminAccount']> | null;
  session: ServerSession | null;
  statelessPayload: StatelessAdminSessionPayload | null;
} {
  if (!rawToken) {
    return { valid: false, reason: 'invalid', admin: null, session: null, statelessPayload: null };
  }
  const tokenHash = hashToken(rawToken);
  if ((db.revokedAdminTokenHashes || []).some((r) => r.hash === tokenHash)) {
    return { valid: false, reason: 'revoked', admin: null, session: null, statelessPayload: null };
  }

  const now = Date.now();
  const idleLimitMs = Math.max(5, db.systemSettings.adminSessionTimeoutMinutes || 15) * 60 * 1000;
  const expectedEmail = getAdminEmail() || db.adminAccount?.email || '';

  // 1) Check stateless HMAC-signed admin session token (cross-instance Vercel compatible)
  const payload = verifyStatelessToken<StatelessAdminSessionPayload>(
    ADMIN_SESSION_TOKEN_PREFIX,
    rawToken
  );
  if (payload) {
    if (
      payload.role !== 'admin' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now ||
      typeof payload.email !== 'string' ||
      !expectedEmail ||
      payload.email.toLowerCase() !== expectedEmail.toLowerCase()
    ) {
      return { valid: false, reason: 'invalid', admin: null, session: null, statelessPayload: null };
    }

    const existingSession =
      db.sessions.find((s) => s.tokenHash === tokenHash && s.role === 'admin') || null;
    const admin = ensureAdminAccountHydrated(db, expectedEmail, sanitizeText(payload.sub, 64));

    if (admin.sessionVersion !== payload.sv) {
      return { valid: false, reason: 'revoked', admin: null, session: null, statelessPayload: null };
    }

    const lastActivity = existingSession ? existingSession.lastActivityAt : Number(payload.act || payload.iat || 0);
    if (!lastActivity || now - lastActivity > idleLimitMs) {
      return {
        valid: false,
        reason: 'expired_idle',
        admin,
        session: existingSession,
        statelessPayload: payload,
      };
    }

    const sessionRecord: ServerSession = existingSession || {
      tokenHash,
      userId: admin.id,
      role: 'admin',
      sessionVersion: admin.sessionVersion,
      rememberMe: false,
      createdAt: Number(payload.iat) || now,
      lastActivityAt: lastActivity,
      expiresAt: payload.exp,
      deviceType: 'Desktop',
      browserInfo: 'Web Browser',
      deviceLabel: 'Serverless Verified Session',
      ipMasked: 'verified',
    };
    if (!existingSession) {
      db.sessions.push(sessionRecord);
    }

    return {
      valid: true,
      admin,
      session: sessionRecord,
      statelessPayload: payload,
    };
  }

  // 2) Fallback: legacy stateful session lookup (same-instance tokens)
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || session.role !== 'admin') {
    return { valid: false, reason: 'invalid', admin: null, session: null, statelessPayload: null };
  }
  const admin = db.adminAccount;
  if (!admin || admin.id !== session.userId || admin.sessionVersion !== session.sessionVersion) {
    return { valid: false, reason: 'revoked', admin: null, session, statelessPayload: null };
  }
  if (now - session.lastActivityAt > idleLimitMs) {
    return { valid: false, reason: 'expired_idle', admin, session, statelessPayload: null };
  }

  return { valid: true, admin, session, statelessPayload: null };
}

function normalizeDeviceType(raw: unknown, ua: string): DeviceTypeLabel {
  if (raw === 'Android' || raw === 'iOS' || raw === 'Desktop') return raw;
  const low = ua.toLowerCase();
  if (/android/.test(low)) return 'Android';
  if (/iphone|ipad|ipod/.test(low)) return 'iOS';
  return 'Desktop';
}

function detectAndroidWebViewUa(ua: string): boolean {
  if (!/android/i.test(ua)) return false;
  return /;\s*wv\)/i.test(ua) || /\bversion\/\d+\.\d+.*chrome\//i.test(ua);
}

function parseBrowserName(ua: string): string {
  if (detectAndroidWebViewUa(ua)) return 'Android WebView';
  if (/edg\//i.test(ua)) return 'Microsoft Edge';
  if (/opr\//i.test(ua) || /opera/i.test(ua)) return 'Opera';
  if (/chrome|crios/i.test(ua)) return 'Chrome';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  if (/safari/i.test(ua)) return 'Safari';
  return 'Web Browser';
}

function parseOsName(ua: string): string {
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/windows/i.test(ua)) return 'Windows';
  if (/mac os|macintosh/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Unknown OS';
}

function buildDeviceDetails(body: unknown, req: Request): UserDeviceDetails {
  const ua = sanitizeText(req.headers['user-agent'], 220) || 'Web / Mobile Browser';
  const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const deviceType = normalizeDeviceType(obj.deviceType, ua);
  const osInfo = sanitizeText(obj.osInfo, 80) || parseOsName(ua);
  const browserInfo = sanitizeText(obj.browserInfo, 80) || parseBrowserName(ua);
  const deviceInfo = sanitizeText(obj.deviceInfo, 120) || `${deviceType} · ${osInfo} · ${browserInfo}`;
  const isWebViewUa = detectAndroidWebViewUa(ua);
  const installStatus: InstallStatusLabel =
    obj.installStatus === 'PWA Installed'
      ? 'PWA Installed'
      : obj.installStatus === 'Android WebView' || isWebViewUa
      ? 'Android WebView'
      : 'Browser Visit';
  return {
    deviceType,
    osInfo,
    browserInfo,
    deviceInfo,
    installStatus,
  };
}

function recordUserVersionDetection(
  user: ServerUser,
  rawVersion: unknown,
  nowIso: string,
  onVersionChange?: (previousVersion: string, newVersion: string) => void
): void {
  const version = isValidSemver(rawVersion) ? rawVersion.trim() : CLIENT_APP_VERSION;
  const prev = user.appDetails?.installedVersion;
  if (!user.versionHistory) {
    user.versionHistory = [];
  }
  if (!prev) {
    user.versionHistory.unshift({
      version,
      detectedAt: nowIso,
      note: 'Initial version detected',
    });
  } else if (prev !== version) {
    user.versionHistory.unshift({
      version,
      detectedAt: nowIso,
      note: `Version changed from v${prev} to v${version}`,
    });
    if (onVersionChange) {
      onVersionChange(prev, version);
    }
  }
  user.versionHistory = user.versionHistory.slice(0, 30);
  user.appDetails = {
    installedVersion: version,
    lastVersionDetectedAt: nowIso,
    lastActivityAt: nowIso,
  };
  user.lastActiveAt = nowIso;
}

const ALLOWED_LOGIN_METHODS = new Set(['Email', 'Google', 'Admin Created']);
function sanitizeLoginMethod(raw: unknown, fallback = 'Email'): string {
  const cleaned = sanitizeText(raw, 40);
  if (ALLOWED_LOGIN_METHODS.has(cleaned)) return cleaned;
  return fallback;
}

function normalizeUserStatusInput(raw: unknown): UserAccountStatus {
  if (raw === 'blocked' || raw === 'suspended') return 'suspended';
  if (raw === 'inactive') return 'inactive';
  return 'active';
}

function logUserActivity(
  db: DatabaseState,
  user: ServerUser,
  opts: {
    type: UserActivityType;
    action: string;
    details: string;
    monthKey?: string;
    appVersion?: string;
    device?: UserDeviceDetails;
    ipMasked?: string;
    timestamp?: string;
  }
): UserActivityEntry {
  const entry: UserActivityEntry = {
    id: crypto.randomUUID(),
    userId: user.id,
    type: opts.type,
    action: sanitizeText(opts.action, 80),
    details: sanitizeText(opts.details, 260),
    monthKey: opts.monthKey ? sanitizeText(opts.monthKey, 16) : undefined,
    appVersion: opts.appVersion || user.appDetails?.installedVersion || CLIENT_APP_VERSION,
    deviceType: opts.device?.deviceType || user.deviceDetails?.deviceType || 'Desktop',
    osInfo: opts.device?.osInfo || user.deviceDetails?.osInfo || 'Unknown OS',
    ipMasked: opts.ipMasked || undefined,
    timestamp: opts.timestamp || new Date().toISOString(),
  };
  appendUserActivity(db, entry);
  return entry;
}

function diffGroceryListChangesAndLog(
  db: DatabaseState,
  user: ServerUser,
  monthKey: string,
  prevItems: StoredGroceryItem[] | null,
  nextItems: StoredGroceryItem[],
  ipMasked: string,
  nowIso: string
): void {
  if (prevItems === null && nextItems.length > 0) {
    logUserActivity(db, user, {
      type: 'list_created',
      action: 'Grocery list created',
      details: `Created monthly list ${monthKey} with ${nextItems.length} item(s)`,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
    return;
  }

  const prevList = prevItems || [];
  if (prevList.length > 0 && nextItems.length === 0) {
    logUserActivity(db, user, {
      type: 'list_deleted',
      action: 'Grocery list cleared',
      details: `Cleared all ${prevList.length} item(s) from ${monthKey} list`,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
    return;
  }

  const prevById = new Map(prevList.map((item) => [item.id, item]));
  const nextById = new Map(nextItems.map((item) => [item.id, item]));

  const added = nextItems.filter((item) => !prevById.has(item.id));
  const deleted = prevList.filter((item) => !nextById.has(item.id));
  const purchasedChanged: Array<{ item: StoredGroceryItem; purchased: boolean }> = [];
  const edited: Array<{ item: StoredGroceryItem; fields: string[] }> = [];

  for (const nextItem of nextItems) {
    const prevItem = prevById.get(nextItem.id);
    if (!prevItem) continue;
    if (prevItem.purchased !== nextItem.purchased) {
      purchasedChanged.push({ item: nextItem, purchased: nextItem.purchased });
    }
    const fields: string[] = [];
    if (prevItem.qty !== nextItem.qty) fields.push(`qty ${prevItem.qty} -> ${nextItem.qty}`);
    if (prevItem.price !== nextItem.price) fields.push(`price ₹${nextItem.price} -> ₹${nextItem.price}`);
    if (prevItem.en !== nextItem.en || prevItem.te !== nextItem.te) fields.push('name updated');
    if (fields.length > 0) {
      edited.push({ item: nextItem, fields });
    }
  }

  const itemName = (i: StoredGroceryItem) => i.en || i.te || 'Item';

  if (added.length > 0) {
    const summary =
      added.length === 1
        ? `Added "${itemName(added[0])}" (${added[0].qty}) in ${monthKey}`
        : `Added ${added.length} items (${added.slice(0, 3).map(itemName).join(', ')}${
            added.length > 3 ? '...' : ''
          }) in ${monthKey}`;
    logUserActivity(db, user, {
      type: 'item_added',
      action: added.length === 1 ? 'Grocery item added' : 'Grocery items added',
      details: summary,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
  }

  if (deleted.length > 0) {
    const summary =
      deleted.length === 1
        ? `Deleted "${itemName(deleted[0])}" from ${monthKey}`
        : `Deleted ${deleted.length} items (${deleted.slice(0, 3).map(itemName).join(', ')}${
            deleted.length > 3 ? '...' : ''
          }) from ${monthKey}`;
    logUserActivity(db, user, {
      type: 'item_deleted',
      action: deleted.length === 1 ? 'Grocery item deleted' : 'Grocery items deleted',
      details: summary,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
  }

  if (purchasedChanged.length > 0) {
    const markedCount = purchasedChanged.filter((p) => p.purchased).length;
    const unmarkedCount = purchasedChanged.length - markedCount;
    const summary =
      purchasedChanged.length === 1
        ? `${purchasedChanged[0].purchased ? 'Marked' : 'Unmarked'} "${itemName(
            purchasedChanged[0].item
          )}" ${purchasedChanged[0].purchased ? 'as purchased' : 'from purchased'} in ${monthKey}`
        : `Updated purchase status for ${purchasedChanged.length} items (${markedCount} purchased, ${unmarkedCount} pending) in ${monthKey}`;
    logUserActivity(db, user, {
      type: 'item_purchased',
      action: markedCount > 0 ? 'Items marked as purchased' : 'Purchase status updated',
      details: summary,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
  }

  if (edited.length > 0) {
    const summary =
      edited.length === 1
        ? `Edited "${itemName(edited[0].item)}" (${edited[0].fields.join(', ')}) in ${monthKey}`
        : `Edited ${edited.length} grocery items in ${monthKey}`;
    logUserActivity(db, user, {
      type: 'item_edited',
      action: edited.length === 1 ? 'Grocery item edited' : 'Grocery items edited',
      details: summary,
      monthKey,
      ipMasked,
      timestamp: nowIso,
    });
  }
}

function serializeNormalUser(user: ServerUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl || '',
    emailVerified: Boolean(user.emailVerified),
    status: user.status,
    notificationPrefs: user.notificationPrefs,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    lastLogoutAt: user.lastLogoutAt || '',
    lastActiveAt: user.lastActiveAt || user.lastLoginAt,
    lastSyncedAt: user.lastSyncedAt || '',
    loginMethod: user.loginMethod || 'Email',
    installedVersion: user.appDetails?.installedVersion || CLIENT_APP_VERSION,
    deviceDetails: user.deviceDetails,
  };
}

function serializeAdminManagedUser(u: ServerUser, db: DatabaseState) {
  const cfg = db.releaseConfig;
  const installedVer = u.appDetails?.installedVersion || CLIENT_APP_VERSION;
  const behindLatest = compareSemver(cfg.currentVersion, installedVer) > 0;
  const belowMin = compareSemver(installedVer, cfg.minSupportedVersion) < 0;
  const updateStatus =
    belowMin || (behindLatest && cfg.isMandatory)
      ? ('update_required' as const)
      : behindLatest
      ? ('update_available' as const)
      : ('up_to_date' as const);

  // Security contract: NEVER include passwordHash, sessionVersion, or auth tokens
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl || '',
    status: u.status,
    statusReason: u.statusReason || '',
    emailVerified: Boolean(u.emailVerified),
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || '',
    lastLogoutAt: u.lastLogoutAt || '',
    lastActiveAt: u.lastActiveAt || u.lastLoginAt || '',
    lastSyncedAt: u.lastSyncedAt || '',
    loginMethod: u.loginMethod || 'Email',
    loginCount: u.loginCount || 0,
    failedLoginCount: u.failedLoginCount || 0,
    activeSessionsCount: db.sessions.filter((s) => s.userId === u.id && s.role === 'user').length,
    deviceDetails: u.deviceDetails,
    installedVersion: installedVer,
    latestVersion: cfg.currentVersion,
    minSupportedVersion: cfg.minSupportedVersion,
    lastVersionDetectedAt: u.appDetails?.lastVersionDetectedAt || u.createdAt,
    lastActivityAt: u.appDetails?.lastActivityAt || u.lastActiveAt || u.lastLoginAt || '',
    updateStatus,
    versionHistory: u.versionHistory || [],
    savedMonthsCount: Object.keys(db.userLists[u.id] || {}).length,
    activityCount: (db.userActivities || []).filter((a) => a.userId === u.id).length,
    passwordSecurityNotice: 'Password protected – not accessible to administrators.',
  };
}

function buildStatelessUserToken(
  user: ServerUser,
  opts: {
    jti: string;
    rememberMe: boolean;
    now: number;
    act: number;
    exp: number;
  }
): string {
  const payload: StatelessUserSessionPayload = {
    jti: opts.jti,
    sub: user.id,
    role: 'user',
    email: user.email,
    name: user.name,
    sv: user.sessionVersion,
    lm: user.loginMethod || 'Email',
    rem: opts.rememberMe,
    ver: user.appDetails?.installedVersion || CLIENT_APP_VERSION,
    cr: user.createdAt,
    ll: user.lastLoginAt || user.createdAt,
    iat: opts.now,
    act: opts.act,
    exp: opts.exp,
  };
  return signStatelessToken(USER_SESSION_TOKEN_PREFIX, payload);
}

function ensureUserHydratedFromToken(
  db: DatabaseState,
  payload: StatelessUserSessionPayload,
  req: Request
): ServerUser {
  const existing = db.users.find((u) => u.id === payload.sub && u.role === 'user');
  if (existing) return existing;

  const nowIso = new Date().toISOString();
  const device = buildDeviceDetails(undefined, req);
  const ver = isValidSemver(payload.ver) ? payload.ver : CLIENT_APP_VERSION;
  const hydrated: ServerUser = {
    id: sanitizeText(payload.sub, 80) || `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    name: sanitizeText(payload.name, 80) || 'Mana Grocery User',
    email: normalizeEmail(payload.email) || '',
    passwordHash: '',
    avatarUrl: '',
    role: 'user',
    status: 'active',
    emailVerified: false,
    inactivityTimeoutMinutes: db.systemSettings.userSessionTimeoutMinutes || 60,
    sessionVersion: Math.max(1, Number(payload.sv) || 1),
    notificationPrefs: { updates: true, announcements: true, pushEnabled: false },
    createdAt: sanitizeText(payload.cr, 40) || nowIso,
    lastLoginAt: sanitizeText(payload.ll, 40) || nowIso,
    lastLogoutAt: '',
    lastActiveAt: nowIso,
    lastSyncedAt: '',
    loginMethod: sanitizeLoginMethod(payload.lm, 'Email'),
    loginCount: 1,
    failedLoginCount: 0,
    deviceDetails: device,
    appDetails: {
      installedVersion: ver,
      lastVersionDetectedAt: nowIso,
      lastActivityAt: nowIso,
    },
    versionHistory: [
      {
        version: ver,
        detectedAt: sanitizeText(payload.cr, 40) || nowIso,
        note: 'Session restored across server instances',
      },
    ],
  };
  db.users.push(hydrated);
  return hydrated;
}

function resolveUserSessionFromToken(
  db: DatabaseState,
  rawToken: string,
  req: Request
): {
  valid: boolean;
  reason?: 'expired_idle' | 'invalid' | 'revoked' | 'blocked';
  user: ServerUser | null;
  session: ServerSession | null;
  statelessPayload: StatelessUserSessionPayload | null;
} {
  if (!rawToken) {
    return { valid: false, reason: 'invalid', user: null, session: null, statelessPayload: null };
  }

  const tokenHash = hashToken(rawToken);
  if ((db.revokedUserTokenHashes || []).some((r) => r.hash === tokenHash)) {
    return { valid: false, reason: 'revoked', user: null, session: null, statelessPayload: null };
  }

  const now = Date.now();
  const baseIdleMin = Math.max(5, db.systemSettings.userSessionTimeoutMinutes || 60);

  // 1) Check stateless HMAC-signed user token (cross-instance Vercel compatible)
  const payload = verifyStatelessToken<StatelessUserSessionPayload>(
    USER_SESSION_TOKEN_PREFIX,
    rawToken
  );
  if (payload) {
    if (
      payload.role !== 'user' ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= now ||
      typeof payload.email !== 'string' ||
      !payload.email
    ) {
      return { valid: false, reason: 'invalid', user: null, session: null, statelessPayload: null };
    }

    const jtiHash = typeof payload.jti === 'string' && payload.jti ? hashToken(payload.jti) : '';
    if (jtiHash && (db.revokedUserTokenHashes || []).some((r) => r.hash === jtiHash)) {
      return { valid: false, reason: 'revoked', user: null, session: null, statelessPayload: null };
    }

    const minRevokedSv = db.revokedUserVersions?.[payload.sub] || 0;
    if (Number(payload.sv || 0) < minRevokedSv) {
      return { valid: false, reason: 'revoked', user: null, session: null, statelessPayload: null };
    }

    const existingUser = db.users.find((u) => u.id === payload.sub && u.role === 'user') || null;
    if (existingUser) {
      if (existingUser.status !== 'active') {
        return {
          valid: false,
          reason: 'blocked',
          user: existingUser,
          session: null,
          statelessPayload: payload,
        };
      }
      if (existingUser.sessionVersion !== payload.sv) {
        return {
          valid: false,
          reason: 'revoked',
          user: existingUser,
          session: null,
          statelessPayload: payload,
        };
      }
    }

    const existingSession =
      db.sessions.find(
        (s) =>
          s.role === 'user' &&
          (s.tokenHash === tokenHash || (Boolean(payload.jti) && s.jti === payload.jti))
      ) || null;

    const lastActivity = existingSession
      ? existingSession.lastActivityAt
      : Number(payload.act || payload.iat || 0);
    const effectiveIdleMin = payload.rem
      ? Math.max(baseIdleMin, 30 * 24 * 60)
      : Math.max(baseIdleMin, 60);
    if (!lastActivity || now - lastActivity > effectiveIdleMin * 60 * 1000) {
      return {
        valid: false,
        reason: 'expired_idle',
        user: existingUser,
        session: existingSession,
        statelessPayload: payload,
      };
    }

    const user = existingUser || ensureUserHydratedFromToken(db, payload, req);
    const device = buildDeviceDetails(undefined, req);
    const sessionRecord: ServerSession = existingSession || {
      tokenHash,
      jti: payload.jti,
      userId: user.id,
      role: 'user',
      sessionVersion: user.sessionVersion,
      rememberMe: Boolean(payload.rem),
      createdAt: Number(payload.iat) || now,
      lastActivityAt: lastActivity,
      expiresAt: payload.exp,
      deviceType: device.deviceType,
      browserInfo: device.browserInfo,
      deviceLabel: device.deviceInfo,
      ipMasked: maskIpAddress(getClientIp(req)),
    };
    if (!existingSession) {
      db.sessions.push(sessionRecord);
    }

    return {
      valid: true,
      user,
      session: sessionRecord,
      statelessPayload: payload,
    };
  }

  // 2) Fallback: legacy opaque stateful session
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.role === 'user');
  if (!session) {
    return { valid: false, reason: 'invalid', user: null, session: null, statelessPayload: null };
  }
  const user = db.users.find((u) => u.id === session.userId && u.role === 'user') || null;
  if (!user || user.sessionVersion !== session.sessionVersion || user.status !== 'active') {
    return {
      valid: false,
      reason: user && user.status !== 'active' ? 'blocked' : 'revoked',
      user,
      session,
      statelessPayload: null,
    };
  }
  const effectiveIdleMin = session.rememberMe ? Math.max(baseIdleMin, 30 * 24 * 60) : baseIdleMin;
  if (now - session.lastActivityAt > effectiveIdleMin * 60 * 1000) {
    return { valid: false, reason: 'expired_idle', user, session, statelessPayload: null };
  }

  return { valid: true, user, session, statelessPayload: null };
}

function createSession(
  db: DatabaseState,
  opts: {
    user?: ServerUser;
    userId: string;
    role: 'user' | 'admin';
    sessionVersion: number;
    rememberMe: boolean;
    device: UserDeviceDetails;
    req: Request;
    res: Response;
  }
): string {
  const now = Date.now();
  const ttlMs =
    opts.role === 'admin'
      ? ADMIN_SESSION_TTL_MS
      : opts.rememberMe
      ? REMEMBER_ME_TTL_MS
      : DEFAULT_SESSION_TTL_MS;
  const jti = crypto.randomUUID();
  const rawToken =
    opts.role === 'user' && opts.user
      ? buildStatelessUserToken(opts.user, {
          jti,
          rememberMe: opts.rememberMe,
          now,
          act: now,
          exp: now + ttlMs,
        })
      : generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const ipMasked = maskIpAddress(getClientIp(opts.req));

  db.sessions.push({
    tokenHash,
    jti: opts.role === 'user' ? jti : undefined,
    userId: opts.userId,
    role: opts.role,
    sessionVersion: opts.sessionVersion,
    rememberMe: opts.rememberMe,
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + ttlMs,
    deviceType: opts.device.deviceType,
    browserInfo: opts.device.browserInfo,
    deviceLabel: opts.device.deviceInfo,
    ipMasked,
  });

  const actorSessions = db.sessions.filter(
    (s) => s.userId === opts.userId && s.role === opts.role
  );
  if (actorSessions.length > 10) {
    const oldest = actorSessions[0].tokenHash;
    db.sessions = db.sessions.filter((s) => s.tokenHash !== oldest);
  }

  setSessionCookie(opts.req, opts.res, rawToken, ttlMs, opts.role);
  return rawToken;
}

function resolveOptionalAuth(req: Request, db: DatabaseState): AuthenticatedContext | null {
  const rawToken = extractRawToken(req, 'user');
  if (!rawToken) return null;
  const resolved = resolveUserSessionFromToken(db, rawToken, req);
  if (!resolved.valid || !resolved.user || !resolved.session) return null;
  return {
    role: 'user',
    user: resolved.user,
    adminId: '',
    actorEmail: resolved.user.email,
    actorName: resolved.user.name,
    session: resolved.session,
    rawToken,
  };
}

function authenticateUserRequest(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  const rawToken = cookieToken || bearerToken;

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = loadDb();
  pruneExpiredState(db);

  let effectiveToken = rawToken;
  let resolved = resolveUserSessionFromToken(db, effectiveToken, req);
  // If bearer token was stale (e.g. rotated) while cookie holds fresh token or vice versa, check the other
  if (!resolved.valid && bearerToken && cookieToken && bearerToken !== cookieToken) {
    const altToken = effectiveToken === cookieToken ? bearerToken : cookieToken;
    const altResolved = resolveUserSessionFromToken(db, altToken, req);
    if (altResolved.valid) {
      effectiveToken = altToken;
      resolved = altResolved;
    }
  }

  if (!resolved.valid || !resolved.user || !resolved.session) {
    const tokenHash = hashToken(effectiveToken);
    if (resolved.session) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb(db);
    }
    clearSessionCookie(req, res, 'user');
    if (resolved.reason === 'expired_idle') {
      res.status(401).json({
        code: 'INACTIVITY_EXPIRED',
        error: 'Session expired due to inactivity. Please log in again.',
      });
      return;
    }
    if (resolved.reason === 'blocked' && resolved.user) {
      res.status(401).json({
        error:
          resolved.user.status === 'suspended'
            ? 'Your account has been suspended by an administrator.'
            : 'Your account has been deactivated by an administrator.',
      });
      return;
    }
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const now = Date.now();
  const user = resolved.user;
  const session = resolved.session;
  session.lastActivityAt = now;
  const nowIso = new Date().toISOString();
  user.lastActiveAt = nowIso;
  if (user.appDetails) {
    user.appDetails.lastActivityAt = nowIso;
  }

  // Slide activity timestamp inside the HttpOnly cookie cleanly across Vercel serverless instances
  if (
    resolved.statelessPayload &&
    (cookies[SESSION_COOKIE_NAME] || now - Number(resolved.statelessPayload.act || 0) > 60_000)
  ) {
    const refreshedToken = buildStatelessUserToken(user, {
      jti: resolved.statelessPayload.jti,
      rememberMe: Boolean(resolved.statelessPayload.rem),
      now: Number(resolved.statelessPayload.iat) || now,
      act: now,
      exp: resolved.statelessPayload.exp,
    });
    const refreshedHash = hashToken(refreshedToken);
    session.tokenHash = refreshedHash;
    const remainingMs = Math.max(60_000, resolved.statelessPayload.exp - now);
    setSessionCookie(req, res, refreshedToken, remainingMs, 'user');
  }
  saveDb(db);

  req.authCtx = {
    role: 'user',
    user,
    adminId: '',
    actorEmail: user.email,
    actorName: user.name,
    session,
    rawToken: effectiveToken,
  };
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawToken = extractRawToken(req, 'admin');
  if (!rawToken) {
    const db = loadDb();
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'critical',
      category: 'admin',
      message: `Unauthenticated admin API access attempt on ${req.path}`,
      actor: 'anonymous',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }

  const db = loadDb();
  pruneExpiredState(db);
  const tokenHash = hashToken(rawToken);
  const existingNonAdmin = db.sessions.find((s) => s.tokenHash === tokenHash && s.role !== 'admin');
  if (existingNonAdmin) {
    const offendingUser = db.users.find((u) => u.id === existingNonAdmin.userId);
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'critical',
      category: 'admin',
      message: `Unauthorized admin API access attempt on ${req.path}`,
      actor: offendingUser?.email || 'non-admin-session',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }

  const resolved = resolveAdminSessionFromToken(db, rawToken);
  if (!resolved.valid || !resolved.admin || !resolved.session) {
    if (resolved.session) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb(db);
    }
    clearSessionCookie(req, res, 'admin');
    if (resolved.reason === 'expired_idle') {
      res.status(401).json({
        code: 'INACTIVITY_EXPIRED',
        error: 'Admin session expired due to inactivity.',
      });
      return;
    }
    res.status(401).json({ error: 'Administrator session expired or invalidated.' });
    return;
  }

  const now = Date.now();
  resolved.session.lastActivityAt = now;
  saveDb(db);

  // Refresh sliding idle timestamp inside the HTTP-only cookie when cookie-based auth is active
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[ADMIN_SESSION_COOKIE_NAME] && resolved.statelessPayload) {
    const refreshedToken = signStatelessToken(ADMIN_SESSION_TOKEN_PREFIX, {
      ...resolved.statelessPayload,
      act: now,
    });
    const remainingMs = Math.max(60_000, resolved.statelessPayload.exp - now);
    setSessionCookie(req, res, refreshedToken, remainingMs, 'admin');
  }

  req.authCtx = {
    role: 'admin',
    user: null,
    adminId: resolved.admin.id,
    actorEmail: resolved.admin.email,
    actorName: resolved.admin.name,
    session: resolved.session,
    rawToken,
  };
  next();
}

function validateMonthKey(monthKey: string): boolean {
  return /^20\d{2}-(0[1-9]|1[0-2])$/.test(monthKey);
}

function sanitizeGroceryItems(rawItems: unknown): StoredGroceryItem[] | null {
  if (!Array.isArray(rawItems) || rawItems.length > 500) return null;
  const clean: StoredGroceryItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const te = sanitizeText(obj.te, 120);
    const en = sanitizeText(obj.en, 120);
    if (!te && !en) continue;
    const qty = sanitizeText(obj.qty, 40) || '1 kg';
    const priceRaw = Number(obj.price);
    const price = Number.isFinite(priceRaw) && priceRaw >= 0 ? Math.min(10000000, priceRaw) : 0;
    clean.push({
      id: sanitizeText(obj.id, 80) || crypto.randomUUID(),
      te,
      en,
      qty,
      price,
      purchased: Boolean(obj.purchased),
      cat: sanitizeText(obj.cat, 80) || 'Custom',
      createdAt: sanitizeText(obj.createdAt, 40) || undefined,
    });
  }
  return clean;
}

function maskEmailPreview(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

function readFirebaseConfigStatus(): { configured: boolean; projectId: string } {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      const pid = sanitizeText(parsed.projectId, 120);
      return { configured: Boolean(pid), projectId: pid };
    }
  } catch {
    // ignore
  }
  return { configured: false, projectId: '' };
}

function getRequestOrigin(req: Request): string {
  const configuredAppUrl = validateHttpsUrl(process.env.APP_URL);
  if (configuredAppUrl) {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // fall through to validated request host
    }
  }
  const proto = isHttpsRequest(req) ? 'https' : req.protocol || 'http';
  const rawForwarded = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'];
  const firstForwarded = typeof rawForwarded === 'string' ? rawForwarded.split(',')[0].trim() : '';
  const rawHost = firstForwarded || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}`;
}

async function createAndMaybeDispatchResetLink(
  db: DatabaseState,
  user: ServerUser,
  req: Request
): Promise<{
  resetLink: string;
  emailDeliveryConfigured: boolean;
  emailSent: boolean;
  expiresInMinutes: number;
}> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const nowIso = new Date().toISOString();

  db.resetChallenges = db.resetChallenges.filter((c) => c.userId !== user.id);
  db.resetChallenges.push({
    id: crypto.randomUUID(),
    tokenHash,
    userId: user.id,
    email: user.email,
    expiresAt: Date.now() + 30 * 60 * 1000,
    used: false,
    createdAt: nowIso,
  });

  const resetLink = `${getRequestOrigin(req)}/?resetToken=${encodeURIComponent(rawToken)}`;
  const smtpWebhook = validateHttpsUrl(process.env.SMTP_WEBHOOK_URL);
  let emailSent = false;

  if (smtpWebhook) {
    try {
      const resp = await fetch(smtpWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          to: user.email,
          name: user.name,
          subject: 'Reset your Mana Grocery password',
          resetLink,
          expiresInMinutes: 30,
        }),
      });
      emailSent = resp.ok;
    } catch {
      emailSent = false;
    }
  }

  return {
    resetLink,
    emailDeliveryConfigured: Boolean(smtpWebhook),
    emailSent,
    expiresInMinutes: 30,
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Baseline Security Headers
  app.use((req, res, next) => {
    const allowAiStudioFrame = shouldUseCrossSiteCookie(req);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!allowAiStudioFrame) {
      res.setHeader('X-Frame-Options', 'DENY');
    }
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const frameAncestors = allowAiStudioFrame
      ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com"
      : "frame-ancestors 'none'";
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://app.glitchtip.com ws://localhost:* http://localhost:*; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; ${frameAncestors}`
    );
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Vary', 'Cookie, Authorization');
    }
    next();
  });

  // Hydrate persistent KV store on cold start, flush writes before responding, and enforce distributed rate limits on auth endpoints
  app.use('/api', async (req, res, next) => {
    try {
      const db = await ensureDbLoaded();
      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        void flushPendingDbSave().finally(() => {
          origJson(body);
        });
        return res;
      }) as typeof res.json;

      if (
        req.method === 'POST' &&
        (req.path.startsWith('/auth/') || req.path.startsWith('/admin/auth/'))
      ) {
        const ip = getClientIp(req);
        const maxReq =
          req.path.startsWith('/admin/auth/')
            ? 12
            : db.systemSettings.rateLimitMaxPerWindow || 25;
        const allowed = await checkRateLimitAsync(
          `dist:${req.path}:${ip}`,
          maxReq,
          15 * 60 * 1000
        );
        if (!allowed) {
          res.status(429).json({ error: 'Too many requests. Please try again later.' });
          return;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  // CSRF check on mutating API calls (normalized for multi-hop proxies & WebViews)
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
      const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer : '';
      const candidateHosts = new Set<string>();
      for (const raw of [req.headers['x-forwarded-host'], req.headers.host]) {
        const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
        for (const item of values) {
          for (const part of item.split(',')) {
            const cleaned = part.trim().toLowerCase().replace(/:(80|443)$/, '');
            if (cleaned) candidateHosts.add(cleaned);
          }
        }
      }
      const configuredAppUrl = validateHttpsUrl(process.env.APP_URL);
      if (configuredAppUrl) {
        try {
          const parsedApp = new URL(configuredAppUrl);
          candidateHosts.add(parsedApp.host.toLowerCase().replace(/:(80|443)$/, ''));
          candidateHosts.add(parsedApp.hostname.toLowerCase());
        } catch {
          // ignore
        }
      }

      const matchesHost = (rawUrl: string): boolean => {
        if (!rawUrl) return false;
        try {
          const parsed = new URL(rawUrl);
          const urlHost = parsed.host.toLowerCase().replace(/:(80|443)$/, '');
          const urlHostname = parsed.hostname.toLowerCase();
          for (const candidate of candidateHosts) {
            if (candidate === urlHost || candidate === urlHostname) return true;
          }
        } catch {
          return false;
        }
        return false;
      };

      const sameOrigin = matchesHost(originHeader) || (!originHeader && matchesHost(refererHeader));
      if (requestedWith !== 'ManaGrocery' && !sameOrigin) {
        const db = loadDb();
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'warning',
          category: 'csrf',
          message: `Blocked cross-origin ${req.method} request to ${req.path}`,
          actor: sanitizeText(originHeader || refererHeader, 120) || 'unknown-origin',
          ipMasked: maskIpAddress(getClientIp(req)),
          timestamp: new Date().toISOString(),
        });
        saveDb(db);
        res.status(403).json({ error: 'Cross-site request blocked.' });
        return;
      }
    }
    next();
  });

  // =========================================================
  // 0. API HEALTH & AVAILABILITY CHECK
  // =========================================================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'mana-grocery-api',
      authProvider: 'server-bcrypt-session',
      storageMode: getDbStorageMode(),
      version: CLIENT_APP_VERSION,
    });
  });

  // =========================================================
  // 1. USER REGISTRATION & LOGIN (NO OTP — BCRYPT PASSWORD)
  // =========================================================
  app.post('/api/auth/register', (req, res) => {
    try {
      const ip = getClientIp(req);
      const ipMasked = maskIpAddress(ip);
      const db = loadDb();
      pruneExpiredState(db);
      const maxReq = db.systemSettings.rateLimitMaxPerWindow || 25;

      if (!checkRateLimit(`register:${ip}`, maxReq, 15 * 60 * 1000)) {
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'warning',
          category: 'rate_limit',
          message: 'Rate limit triggered on user registration endpoint.',
          actor: 'client',
          ipMasked,
          timestamp: new Date().toISOString(),
        });
        saveDb(db);
        res.status(429).json({ error: 'Too many registration requests. Please wait a few minutes.' });
        return;
      }

      const name = sanitizeText(req.body?.name, 80);
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
      const installedVersion = isValidSemver(req.body?.installedVersion)
        ? req.body.installedVersion.trim()
        : CLIENT_APP_VERSION;
      const deviceDetails = buildDeviceDetails(req.body, req);

      if (name.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!email) {
        res.status(400).json({ error: 'Invalid email address. Please enter a valid email.' });
        return;
      }
      if (email === getAdminEmail() || (db.adminAccount && email === db.adminAccount.email)) {
        res.status(403).json({
          error:
            'This email address is reserved for administrator access. Please register a normal user account with a different email, or sign in via Admin Access.',
        });
        return;
      }
      if (db.users.some((u) => u.email === email)) {
        res.status(409).json({ error: 'Email already registered. Please log in instead.' });
        return;
      }

      const pwCheck = validateStrongPassword(password);
      if (!pwCheck.valid) {
        res.status(400).json({
          error: `Password does not meet requirements. ${pwCheck.reason || ''}`.trim(),
        });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const loginMethod = sanitizeLoginMethod(req.body?.loginMethod, 'Email');
      const user: ServerUser = {
        id: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        name,
        email,
        passwordHash: hashPasswordBcrypt(password),
        avatarUrl: '',
        role: 'user', // Strictly hardcoded; never accept role from client body
        status: 'active',
        emailVerified: false,
        inactivityTimeoutMinutes: db.systemSettings.userSessionTimeoutMinutes || 60,
        sessionVersion: 1,
        notificationPrefs: {
          updates: true,
          announcements: true,
          pushEnabled: false,
        },
        createdAt: nowIso,
        lastLoginAt: nowIso,
        lastLogoutAt: '',
        lastActiveAt: nowIso,
        lastSyncedAt: '',
        loginMethod,
        loginCount: 1,
        failedLoginCount: 0,
        deviceDetails,
        appDetails: {
          installedVersion,
          lastVersionDetectedAt: nowIso,
          lastActivityAt: nowIso,
        },
        versionHistory: [
          {
            version: installedVersion,
            detectedAt: nowIso,
            note: 'Account created on this version',
          },
        ],
      };

      db.users.push(user);
      const rawToken = createSession(db, {
        user,
        userId: user.id,
        role: 'user',
        sessionVersion: user.sessionVersion,
        rememberMe: true,
        device: deviceDetails,
        req,
        res,
      });

      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        email: user.email,
        role: 'user',
        outcome: 'success',
        deviceType: deviceDetails.deviceType,
        browserInfo: deviceDetails.browserInfo,
        deviceLabel: deviceDetails.deviceInfo,
        ipMasked,
        timestamp: nowIso,
      });
      logUserActivity(db, user, {
        type: 'account_created',
        action: 'Account created',
        details: `Registered new account via ${loginMethod} on v${installedVersion}`,
        appVersion: installedVersion,
        device: deviceDetails,
        ipMasked,
        timestamp: nowIso,
      });
      logUserActivity(db, user, {
        type: 'login_success',
        action: 'Successful login',
        details: `Initial sign-in via ${loginMethod} (${deviceDetails.deviceType} · ${deviceDetails.browserInfo})`,
        appVersion: installedVersion,
        device: deviceDetails,
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);

      res.status(201).json({
        token: rawToken,
        user: serializeNormalUser(user),
      });
    } catch (err) {
      console.error('[auth/register] internal error:', err);
      res.status(503).json({
        error: 'Registration service temporarily unavailable. Please try again.',
      });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);
    const maxReq = db.systemSettings.rateLimitMaxPerWindow || 25;

    if (!checkRateLimit(`login:${ip}`, maxReq, 15 * 60 * 1000)) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'rate_limit',
        message: 'Rate limit exceeded on user login endpoint.',
        actor: 'client',
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body?.rememberMe);
    const loginMethod = sanitizeLoginMethod(req.body?.loginMethod, 'Email');
    const installedVersion = isValidSemver(req.body?.installedVersion)
      ? req.body.installedVersion.trim()
      : CLIENT_APP_VERSION;
    const deviceDetails = buildDeviceDetails(req.body, req);
    const nowIso = new Date().toISOString();

    if (!email || !password) {
      res.status(400).json({ error: 'Email address and password are required.' });
      return;
    }

    const user = db.users.find((u) => u.email === email && u.role === 'user');
    if (!user) {
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userName: 'Unknown',
        email,
        role: 'user',
        outcome: 'failed',
        reason: 'Account not found',
        deviceType: deviceDetails.deviceType,
        browserInfo: deviceDetails.browserInfo,
        deviceLabel: deviceDetails.deviceInfo,
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    if (user.status === 'suspended' || user.status === 'inactive') {
      const reasonText =
        user.statusReason ||
        (user.status === 'suspended'
          ? 'Account blocked by administrator'
          : 'Account deactivated by administrator');
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        email: user.email,
        role: 'user',
        outcome: 'suspended',
        suspicious: true,
        reason: reasonText,
        deviceType: deviceDetails.deviceType,
        browserInfo: deviceDetails.browserInfo,
        deviceLabel: deviceDetails.deviceInfo,
        ipMasked,
        timestamp: nowIso,
      });
      logUserActivity(db, user, {
        type: 'login_failed',
        action: 'Blocked login attempt',
        details: `Sign-in rejected (${reasonText}) via ${loginMethod}`,
        appVersion: installedVersion,
        device: deviceDetails,
        ipMasked,
        timestamp: nowIso,
      });
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'account',
        message: `Blocked login for ${user.status} account (${user.email})`,
        actor: user.email,
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);
      res.status(403).json({
        error:
          user.status === 'suspended'
            ? 'Your account has been blocked by an administrator.'
            : 'Your account is currently deactivated. Contact support or administrator.',
      });
      return;
    }

    const passwordValid = verifyPasswordBcrypt(password, user.passwordHash);
    if (!passwordValid) {
      user.failedLoginCount = (user.failedLoginCount || 0) + 1;
      const isSuspicious = user.failedLoginCount >= 5;
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        email: user.email,
        role: 'user',
        outcome: 'failed',
        suspicious: isSuspicious,
        reason: isSuspicious ? 'Repeated incorrect password attempts' : 'Incorrect password',
        deviceType: deviceDetails.deviceType,
        browserInfo: deviceDetails.browserInfo,
        deviceLabel: deviceDetails.deviceInfo,
        ipMasked,
        timestamp: nowIso,
      });
      logUserActivity(db, user, {
        type: 'login_failed',
        action: 'Failed login attempt',
        details: isSuspicious
          ? `Repeated invalid password attempt #${user.failedLoginCount} (${deviceDetails.deviceType} · ${deviceDetails.browserInfo})`
          : `Incorrect password entered (${deviceDetails.deviceType} · ${deviceDetails.browserInfo})`,
        appVersion: installedVersion,
        device: deviceDetails,
        ipMasked,
        timestamp: nowIso,
      });
      if (isSuspicious) {
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'warning',
          category: 'auth',
          message: `Suspicious repeated failed password attempts for ${user.email}`,
          actor: user.email,
          ipMasked,
          timestamp: nowIso,
        });
      }
      saveDb(db);
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    user.lastLoginAt = nowIso;
    user.loginMethod = loginMethod;
    user.loginCount = (user.loginCount || 0) + 1;
    user.deviceDetails = deviceDetails;
    recordUserVersionDetection(user, installedVersion, nowIso, (prevVer, nextVer) => {
      logUserActivity(db, user, {
        type: 'version_updated',
        action: 'App version updated',
        details: `Updated Mana Grocery from v${prevVer} to v${nextVer}`,
        appVersion: nextVer,
        device: deviceDetails,
        ipMasked,
        timestamp: nowIso,
      });
    });

    const rawToken = createSession(db, {
      user,
      userId: user.id,
      role: 'user',
      sessionVersion: user.sessionVersion,
      rememberMe,
      device: deviceDetails,
      req,
      res,
    });

    appendLoginActivity(db, {
      id: crypto.randomUUID(),
      userId: user.id,
      userName: user.name,
      email: user.email,
      role: 'user',
      outcome: 'success',
      deviceType: deviceDetails.deviceType,
      browserInfo: deviceDetails.browserInfo,
      deviceLabel: deviceDetails.deviceInfo,
      ipMasked,
      timestamp: nowIso,
    });
    logUserActivity(db, user, {
      type: 'login_success',
      action: 'Successful login',
      details: `Signed in via ${loginMethod} (${deviceDetails.deviceType} · ${deviceDetails.osInfo} · ${deviceDetails.browserInfo})`,
      appVersion: installedVersion,
      device: deviceDetails,
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      token: rawToken,
      user: serializeNormalUser(user),
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    if (!checkRateLimit(`forgot-pw:${ip}`, 8, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many password reset requests. Please try later.' });
      return;
    }

    const user = db.users.find((u) => u.email === email && u.role === 'user');
    const smtpConfigured = Boolean(validateHttpsUrl(process.env.SMTP_WEBHOOK_URL));

    if (!smtpConfigured) {
      res.json({
        ok: true,
        emailDeliveryConfigured: false,
        emailSent: false,
        message:
          'Password reset email delivery is not configured on this server. Please contact an administrator to issue a verified password reset link.',
      });
      return;
    }

    if (!user || user.status === 'suspended') {
      res.json({
        ok: true,
        emailDeliveryConfigured: true,
        emailSent: true,
        message: 'If an active account matches that email, a password reset link has been sent.',
      });
      return;
    }

    const dispatch = await createAndMaybeDispatchResetLink(db, user, req);
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'auth',
      message: `Password reset requested for ${user.email}`,
      actor: user.email,
      ipMasked,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.json({
      ok: true,
      emailDeliveryConfigured: dispatch.emailDeliveryConfigured,
      emailSent: dispatch.emailSent,
      message: 'If an active account matches that email, a password reset link has been sent.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const rawToken = sanitizeText(req.body?.token, 256);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!rawToken) {
      res.status(400).json({ error: 'Reset token is missing or invalid.' });
      return;
    }
    const pwCheck = validateStrongPassword(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    const tokenHash = hashToken(rawToken);
    const challenge = db.resetChallenges.find(
      (c) => c.tokenHash === tokenHash && !c.used && c.expiresAt > Date.now()
    );
    if (!challenge) {
      res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
      return;
    }

    const user = db.users.find((u) => u.id === challenge.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.passwordHash = hashPasswordBcrypt(newPassword);
    user.sessionVersion += 1;
    db.revokedUserVersions[user.id] = user.sessionVersion;
    db.sessions = db.sessions.filter((s) => !(s.userId === user.id && s.role === 'user'));
    challenge.used = true;

    logUserActivity(db, user, {
      type: 'password_reset',
      action: 'Password reset',
      details: 'Password reset completed using single-use verification link',
      ipMasked,
      timestamp: nowIso,
    });
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'auth',
      message: `Password reset completed for ${user.email}`,
      actor: user.email,
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({ ok: true, message: 'Password updated successfully. You can now log in.' });
  });

  // =========================================================
  // 2. USER SESSION, PROFILE MANAGEMENT & ACCOUNT ACTIONS
  // =========================================================
  app.get('/api/auth/session', authenticateUserRequest, (req: AuthedRequest, res) => {
    const user = req.authCtx!.user!;
    res.json({ user: serializeNormalUser(user) });
  });

  app.post('/api/auth/heartbeat', authenticateUserRequest, (_req: AuthedRequest, res) => {
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', authenticateUserRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (typeof req.body?.name === 'string') {
      const nextName = sanitizeText(req.body.name, 80);
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      user.name = nextName;
    }

    if (typeof req.body?.avatarUrl === 'string') {
      const nextAvatar = req.body.avatarUrl.trim() ? sanitizeAvatarUrl(req.body.avatarUrl) : '';
      if (req.body.avatarUrl.trim() && !nextAvatar) {
        res.status(400).json({
          error: 'Profile photo must be a safe PNG, JPG, WebP image (under 200KB) or HTTPS URL.',
        });
        return;
      }
      user.avatarUrl = nextAvatar;
    }

    if (req.body?.notificationPrefs && typeof req.body.notificationPrefs === 'object') {
      const p = req.body.notificationPrefs as Partial<NotificationPrefs>;
      user.notificationPrefs = {
        updates: typeof p.updates === 'boolean' ? p.updates : user.notificationPrefs.updates,
        announcements:
          typeof p.announcements === 'boolean'
            ? p.announcements
            : user.notificationPrefs.announcements,
        pushEnabled:
          typeof p.pushEnabled === 'boolean' ? p.pushEnabled : user.notificationPrefs.pushEnabled,
      };
    }

    saveDb(db);
    res.json({ user: serializeNormalUser(user) });
  });

  app.post('/api/auth/change-password', authenticateUserRequest, (req: AuthedRequest, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (!verifyPasswordBcrypt(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const pwCheck = validateStrongPassword(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match.' });
      return;
    }

    user.passwordHash = hashPasswordBcrypt(newPassword);
    user.sessionVersion += 1;
    db.revokedUserVersions[user.id] = user.sessionVersion;
    const currentHash = req.authCtx!.session.tokenHash;
    const currentSession = req.authCtx!.session;
    db.sessions = db.sessions.filter(
      (s) => !(s.userId === user.id && s.role === 'user' && s.tokenHash !== currentHash)
    );
    const activeSession = db.sessions.find((s) => s.tokenHash === currentHash);
    let nextClientToken = '';
    if (activeSession) {
      activeSession.sessionVersion = user.sessionVersion;
      const nowMs = Date.now();
      nextClientToken = buildStatelessUserToken(user, {
        jti: activeSession.jti || crypto.randomUUID(),
        rememberMe: activeSession.rememberMe,
        now: activeSession.createdAt || nowMs,
        act: nowMs,
        exp: activeSession.expiresAt || nowMs + DEFAULT_SESSION_TTL_MS,
      });
      activeSession.tokenHash = hashToken(nextClientToken);
      setSessionCookie(
        req,
        res,
        nextClientToken,
        Math.max(60_000, (activeSession.expiresAt || nowMs + DEFAULT_SESSION_TTL_MS) - nowMs),
        'user'
      );
    } else if (currentSession) {
      const nowMs = Date.now();
      nextClientToken = buildStatelessUserToken(user, {
        jti: currentSession.jti || crypto.randomUUID(),
        rememberMe: currentSession.rememberMe,
        now: currentSession.createdAt || nowMs,
        act: nowMs,
        exp: currentSession.expiresAt || nowMs + DEFAULT_SESSION_TTL_MS,
      });
      setSessionCookie(
        req,
        res,
        nextClientToken,
        Math.max(60_000, (currentSession.expiresAt || nowMs + DEFAULT_SESSION_TTL_MS) - nowMs),
        'user'
      );
    }

    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    logUserActivity(db, user, {
      type: 'password_changed',
      action: 'Password changed',
      details: 'Account password updated by user',
      ipMasked,
      timestamp: nowIso,
    });
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'auth',
      message: `Password changed by ${user.email}`,
      actor: user.email,
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({ ok: true, token: nextClientToken || undefined, message: 'Password updated successfully.' });
  });

  app.post('/api/auth/logout', authenticateUserRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const session = req.authCtx!.session;
    const tokenHash = session.tokenHash;
    const exp = session.expiresAt || Date.now() + REMEMBER_ME_TTL_MS;
    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    const user = db.users.find((u) => u.id === req.authCtx!.user!.id);
    if (user) {
      user.lastLogoutAt = nowIso;
      user.lastActiveAt = nowIso;
      logUserActivity(db, user, {
        type: 'logout',
        action: 'User logged out',
        details: `Signed out from ${req.authCtx!.session.deviceLabel}`,
        ipMasked,
        timestamp: nowIso,
      });
    }
    db.revokedUserTokenHashes.push({ hash: tokenHash, expiresAt: exp });
    if (session.jti) {
      db.revokedUserTokenHashes.push({ hash: hashToken(session.jti), expiresAt: exp });
    }
    db.revokedUserTokenHashes = db.revokedUserTokenHashes.slice(-400);
    db.sessions = db.sessions.filter(
      (s) => s.tokenHash !== tokenHash && !(session.jti && s.jti === session.jti)
    );
    saveDb(db);
    clearSessionCookie(req, res, 'user');
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', authenticateUserRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    const user = db.users.find((u) => u.id === req.authCtx!.user!.id);
    if (user) {
      user.sessionVersion += 1;
      db.revokedUserVersions[user.id] = user.sessionVersion;
      user.lastLogoutAt = nowIso;
      user.lastActiveAt = nowIso;
      logUserActivity(db, user, {
        type: 'logout',
        action: 'Logged out all devices',
        details: 'Terminated all active sessions across devices',
        ipMasked,
        timestamp: nowIso,
      });
      db.sessions = db.sessions.filter((s) => !(s.userId === user.id && s.role === 'user'));
      saveDb(db);
    }
    clearSessionCookie(req, res, 'user');
    res.json({ ok: true });
  });

  app.post('/api/auth/delete-account', authenticateUserRequest, (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (!password || !verifyPasswordBcrypt(password, user.passwordHash)) {
      res.status(401).json({ error: 'Please enter your current password to confirm account deletion.' });
      return;
    }

    db.revokedUserVersions[user.id] = Number.MAX_SAFE_INTEGER;
    db.users = db.users.filter((u) => u.id !== user.id);
    db.sessions = db.sessions.filter((s) => !(s.userId === user.id && s.role === 'user'));
    delete db.userLists[user.id];
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'account',
      message: `User deleted their own account (${user.email})`,
      actor: user.email,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    clearSessionCookie(req, res, 'user');
    res.json({ ok: true });
  });

  // =========================================================
  // 3. ISOLATED USER GROCERY LISTS & SHOPPING HISTORY
  // =========================================================
  app.get('/api/user/lists', authenticateUserRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const lists = db.userLists[req.authCtx!.user!.id] || {};
    res.json({ lists });
  });

  app.get('/api/user/lists/:monthKey', authenticateUserRequest, (req: AuthedRequest, res) => {
    const monthKey = sanitizeText(req.params.monthKey, 10);
    if (!validateMonthKey(monthKey)) {
      res.status(400).json({ error: 'Invalid month format.' });
      return;
    }
    const db = loadDb();
    const record = db.userLists[req.authCtx!.user!.id]?.[monthKey] || null;
    res.json({ monthKey, record });
  });

  app.put('/api/user/lists/:monthKey', authenticateUserRequest, (req: AuthedRequest, res) => {
    const monthKey = sanitizeText(req.params.monthKey, 10);
    if (!validateMonthKey(monthKey)) {
      res.status(400).json({ error: 'Invalid month format.' });
      return;
    }
    const cleanItems = sanitizeGroceryItems(req.body?.items);
    if (!cleanItems) {
      res.status(400).json({ error: 'Invalid grocery items payload.' });
      return;
    }
    const budgetRaw = Number(req.body?.monthlyBudget);
    const monthlyBudget =
      Number.isFinite(budgetRaw) && budgetRaw >= 0 ? Math.min(10000000, budgetRaw) : 5000;

    const db = loadDb();
    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    const userId = req.authCtx!.user!.id;
    if (!db.userLists[userId]) {
      db.userLists[userId] = {};
    }
    const prevRecord = db.userLists[userId][monthKey] || null;
    const record = {
      items: cleanItems,
      monthlyBudget,
      updatedAt: nowIso,
    };
    db.userLists[userId][monthKey] = record;

    const user = db.users.find((u) => u.id === userId);
    if (user) {
      user.lastSyncedAt = nowIso;
      user.lastActiveAt = nowIso;
      diffGroceryListChangesAndLog(
        db,
        user,
        monthKey,
        prevRecord ? prevRecord.items : null,
        cleanItems,
        ipMasked,
        nowIso
      );
    }
    saveDb(db);
    res.json({ monthKey, record });
  });

  const CLIENT_ALLOWED_ACTIVITY_TYPES = new Set<UserActivityType>([
    'item_added',
    'item_edited',
    'item_deleted',
    'item_purchased',
    'list_created',
    'list_deleted',
    'list_shared',
    'pdf_exported',
    'language_changed',
    'version_updated',
  ]);

  app.post('/api/user/activity', authenticateUserRequest, (req: AuthedRequest, res) => {
    const userId = req.authCtx!.user!.id;
    const ipMasked = maskIpAddress(getClientIp(req));
    if (!checkRateLimit(`user-act:${userId}`, 90, 60 * 1000)) {
      res.status(429).json({ error: 'Activity rate limit reached.' });
      return;
    }

    const rawType = sanitizeText(req.body?.type, 40) as UserActivityType;
    if (!CLIENT_ALLOWED_ACTIVITY_TYPES.has(rawType)) {
      res.status(400).json({ error: 'Unsupported activity event type.' });
      return;
    }

    const action = sanitizeText(req.body?.action, 80);
    const details = sanitizeText(req.body?.details, 260);
    if (!action || !details) {
      res.status(400).json({ error: 'Activity action and details are required.' });
      return;
    }
    // Safety guard: never accept password-like or token-like payloads into activity logs
    if (/(password|bearer\s+[a-z0-9._-]+|mgadm1\.|mgch1\.|secret\s*[:=])/i.test(`${action} ${details}`)) {
      res.status(400).json({ error: 'Sensitive credentials cannot be recorded in activity logs.' });
      return;
    }

    const rawMonth = sanitizeText(req.body?.monthKey, 10);
    const monthKey = rawMonth && validateMonthKey(rawMonth) ? rawMonth : undefined;
    const appVersion = isValidSemver(req.body?.appVersion)
      ? req.body.appVersion.trim()
      : undefined;
    const device = buildDeviceDetails(req.body, req);

    const db = loadDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.lastActiveAt = nowIso;
    if (rawType === 'version_updated' && appVersion) {
      recordUserVersionDetection(user, appVersion, nowIso);
    }
    const entry = logUserActivity(db, user, {
      type: rawType,
      action,
      details,
      monthKey,
      appVersion,
      device,
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);
    res.status(201).json({ ok: true, id: entry.id });
  });

  // Protect user activity logs against unauthorized editing or deletion
  app.all('/api/user/activity/:id?', (_req, res) => {
    res.status(403).json({
      error: 'Activity records are immutable audit logs and cannot be edited or deleted.',
    });
  });

  // =========================================================
  // 4. VERSION CHECK, AUTOMATIC TELEMETRY & DOWNLOAD TRACKING
  // =========================================================
  app.get('/api/version/check', (req, res) => {
    const fileMeta = readAuthoritativeVersionMeta();
    const rawInstalled = sanitizeText(req.query.installedVersion, 24) || fileMeta.version;
    const installedVersion = isValidSemver(rawInstalled) ? rawInstalled : fileMeta.version;

    const db = loadDb();
    const cfg = { ...db.releaseConfig };

    if (
      isValidSemver(fileMeta.version) &&
      (cfg.publishedBy === 'system' || compareSemver(fileMeta.version, cfg.currentVersion) > 0)
    ) {
      cfg.currentVersion = fileMeta.version;
      cfg.previousVersion = fileMeta.previousVersion;
      cfg.androidApkVersion = fileMeta.androidApkVersion;
      cfg.buildNumber = fileMeta.buildNumber;
      cfg.commit = fileMeta.commit;
      cfg.deploymentStatus = fileMeta.deploymentStatus;
      cfg.minSupportedVersion = fileMeta.minimumSupportedVersion;
      if (fileMeta.releaseNotes) cfg.releaseNotesEn = fileMeta.releaseNotes;
      if (fileMeta.releaseNotesTe) cfg.releaseNotesTe = fileMeta.releaseNotesTe;
      if (!cfg.apkDownloadUrl && fileMeta.apkDownloadUrl) {
        const validApk = validateHttpsUrl(fileMeta.apkDownloadUrl);
        if (validApk) cfg.apkDownloadUrl = validApk;
      }
      if (fileMeta.releaseDate) cfg.publishedAt = fileMeta.releaseDate;
    }

    const updateAvailable = compareSemver(cfg.currentVersion, installedVersion) > 0;
    const belowMinimum = compareSemver(installedVersion, cfg.minSupportedVersion) < 0;
    const isMandatory = belowMinimum || (updateAvailable && cfg.isMandatory);

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      installedVersion,
      version: cfg.currentVersion,
      latestVersion: cfg.currentVersion,
      previousVersion: cfg.previousVersion || fileMeta.previousVersion,
      androidApkVersion: cfg.androidApkVersion || fileMeta.androidApkVersion,
      buildNumber: cfg.buildNumber || fileMeta.buildNumber,
      commit: cfg.commit || fileMeta.commit,
      deploymentStatus: cfg.deploymentStatus || fileMeta.deploymentStatus,
      minSupportedVersion: cfg.minSupportedVersion,
      updateAvailable,
      belowMinimum,
      isMandatory,
      mandatoryReason:
        cfg.mandatoryReason ||
        (belowMinimum
          ? `Your installed version (v${installedVersion}) is below the minimum supported version (v${cfg.minSupportedVersion}).`
          : 'Critical security and data protection update required.'),
      releaseNotesEn: cfg.releaseNotesEn,
      releaseNotesTe: cfg.releaseNotesTe,
      updateMessage: updateAvailable
        ? `Version v${cfg.currentVersion} is available for Mana Grocery.`
        : fileMeta.updateMessage || 'You are using the latest version.',
      releaseDate: cfg.publishedAt,
      announcementTitle: cfg.announcementTitle,
      announcementBody: cfg.announcementBody,
      apkDownloadUrl: cfg.apkDownloadUrl,
      apkSha256: cfg.apkSha256,
      iosStoreUrl: cfg.iosStoreUrl,
      publishedAt: cfg.publishedAt,
      notificationsFeed: db.notificationsFeed.slice(0, 12),
    });
  });

  app.post('/api/telemetry/checkin', (req, res) => {
    const db = loadDb();
    if (!db.systemSettings.enableUsageTelemetry) {
      res.json({ ok: true });
      return;
    }

    const rawDeviceId = sanitizeText(req.body?.deviceId, 128);
    const version = sanitizeText(req.body?.version, 24) || CLIENT_APP_VERSION;
    if (!rawDeviceId || !isValidSemver(version)) {
      res.status(400).json({ error: 'Invalid telemetry payload.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const device = buildDeviceDetails(req.body, req);
    const authed = resolveOptionalAuth(req, db);
    const deviceHash = hashToken(rawDeviceId).slice(0, 24);
    const existing = db.deviceReports[deviceHash];

    db.deviceReports[deviceHash] = {
      deviceHash,
      userId: authed?.user?.id || existing?.userId || null,
      userName: authed?.user?.name || existing?.userName || 'Guest Visitor',
      deviceType: device.deviceType,
      osInfo: device.osInfo,
      browserInfo: device.browserInfo,
      installStatus: device.installStatus,
      version,
      firstSeenAt: existing?.firstSeenAt || nowIso,
      lastSeenAt: nowIso,
    };

    if (authed?.user) {
      const dbUser = db.users.find((u) => u.id === authed.user!.id);
      if (dbUser) {
        dbUser.deviceDetails = device;
        const ipMasked = maskIpAddress(getClientIp(req));
        recordUserVersionDetection(dbUser, version, nowIso, (prevVer, nextVer) => {
          logUserActivity(db, dbUser, {
            type: 'version_updated',
            action: 'App version updated',
            details: `Updated Mana Grocery from v${prevVer} to v${nextVer}`,
            appVersion: nextVer,
            device,
            ipMasked,
            timestamp: nowIso,
          });
        });
      }
    }

    for (const key of Object.keys(db.downloadStats.records)) {
      if (key.startsWith(`${deviceHash.slice(0, 16)}:`)) {
        db.downloadStats.records[key].lastActiveAt = nowIso;
        db.downloadStats.records[key].lastVersionDetected = version;
        if (authed?.user) {
          db.downloadStats.records[key].userId = authed.user.id;
          db.downloadStats.records[key].userName = authed.user.name;
        }
      }
    }

    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/telemetry/download', (req, res) => {
    const db = loadDb();
    if (!db.systemSettings.enableUsageTelemetry) {
      res.json({ ok: true });
      return;
    }

    const rawDeviceId = sanitizeText(req.body?.deviceId, 128);
    const channel: 'pwa' | 'apk' = req.body?.channel === 'apk' ? 'apk' : 'pwa';
    const version = sanitizeText(req.body?.version, 24) || CLIENT_APP_VERSION;
    if (!rawDeviceId || !isValidSemver(version)) {
      res.status(400).json({ error: 'Invalid download event.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const device = buildDeviceDetails(req.body, req);
    const authed = resolveOptionalAuth(req, db);
    const devicePrefix = hashToken(rawDeviceId).slice(0, 16);
    const dedupeKey = `${devicePrefix}:${channel}`;

    if (!db.downloadStats.records[dedupeKey]) {
      db.downloadStats.totalDownloads += 1;
      if (channel === 'apk') {
        db.downloadStats.apkDownloads += 1;
      } else {
        db.downloadStats.pwaInstalls += 1;
      }
      db.downloadStats.records[dedupeKey] = {
        key: dedupeKey,
        userId: authed?.user?.id || null,
        userName: authed?.user?.name || 'Guest User',
        deviceType: device.deviceType,
        channel,
        version,
        installedAt: nowIso,
        lastActiveAt: nowIso,
        lastVersionDetected: version,
      };
    } else {
      db.downloadStats.records[dedupeKey].lastActiveAt = nowIso;
      db.downloadStats.records[dedupeKey].lastVersionDetected = version;
    }

    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================
  // 5. TWO-STEP ADMIN AUTH (EMAIL + PASSWORD -> 6-DIGIT PIN)
  // =========================================================
  const setPinChallengeCookie = (req: Request, res: Response, token: string): void => {
    setHttpOnlyCookie(
      req,
      res,
      ADMIN_PIN_CHALLENGE_COOKIE,
      token,
      Math.floor(ADMIN_PIN_CHALLENGE_TTL_MS / 1000)
    );
  };

  const clearPinChallengeCookie = (req: Request, res: Response): void => {
    setHttpOnlyCookie(req, res, ADMIN_PIN_CHALLENGE_COOKIE, '', 0);
  };

  const readEffectiveLockout = (req: Request, db: DatabaseState) => {
    const now = Date.now();
    const cookies = parseCookies(req.headers.cookie);
    const cookiePayload = verifyStatelessToken<StatelessAdminLockPayload>(
      ADMIN_LOCK_TOKEN_PREFIX,
      cookies[ADMIN_LOCKOUT_COOKIE] || ''
    );
    let failedAttempts = db.adminLockout.failedAttempts || 0;
    let windowStartAt = db.adminLockout.windowStartAt || 0;
    let lockedUntil = db.adminLockout.lockedUntil || 0;

    if (cookiePayload) {
      const cWin = Number(cookiePayload.win) || 0;
      const cFails = Number(cookiePayload.fails) || 0;
      const cLock = Number(cookiePayload.lock) || 0;
      if (cLock > now && cLock > lockedUntil) {
        lockedUntil = cLock;
      }
      if (cWin > 0 && now - cWin <= ADMIN_LOCKOUT_DURATION_MS && cFails > failedAttempts) {
        failedAttempts = cFails;
        windowStartAt = cWin;
      }
    }
    if (lockedUntil > 0 && lockedUntil <= now) {
      lockedUntil = 0;
      failedAttempts = 0;
      windowStartAt = 0;
    }
    return { failedAttempts, windowStartAt, lockedUntil };
  };

  const writeLockoutCookie = (
    req: Request,
    res: Response,
    state: { failedAttempts: number; windowStartAt: number; lockedUntil: number }
  ) => {
    const token = signStatelessToken(ADMIN_LOCK_TOKEN_PREFIX, {
      fails: state.failedAttempts,
      win: state.windowStartAt,
      lock: state.lockedUntil,
    });
    setHttpOnlyCookie(
      req,
      res,
      ADMIN_LOCKOUT_COOKIE,
      token,
      Math.ceil(ADMIN_LOCKOUT_DURATION_MS / 1000)
    );
  };

  const clearLockoutCookie = (req: Request, res: Response) => {
    setHttpOnlyCookie(req, res, ADMIN_LOCKOUT_COOKIE, '', 0);
  };

  const getLockoutRemainingMinutes = (lockState: { lockedUntil: number }): number => {
    const now = Date.now();
    if (lockState.lockedUntil > now) {
      return Math.max(1, Math.ceil((lockState.lockedUntil - now) / 60000));
    }
    return 0;
  };

  const recordAdminFailedAttempt = (
    req: Request,
    res: Response,
    db: DatabaseState,
    opts: { email: string; reason: string; device: UserDeviceDetails; ipMasked: string }
  ): boolean => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const current = readEffectiveLockout(req, db);
    if (!current.windowStartAt || now - current.windowStartAt > ADMIN_LOCKOUT_DURATION_MS) {
      db.adminLockout.windowStartAt = now;
      db.adminLockout.failedAttempts = 1;
    } else {
      db.adminLockout.windowStartAt = current.windowStartAt;
      db.adminLockout.failedAttempts = current.failedAttempts + 1;
    }

    let lockedNow = false;
    if (db.adminLockout.failedAttempts >= ADMIN_LOCKOUT_MAX_ATTEMPTS) {
      db.adminLockout.lockedUntil = now + ADMIN_LOCKOUT_DURATION_MS;
      lockedNow = true;
    }

    writeLockoutCookie(req, res, db.adminLockout);

    appendLoginActivity(db, {
      id: crypto.randomUUID(),
      userId: db.adminAccount?.id,
      userName: db.adminAccount?.name || 'Administrator',
      email: opts.email,
      role: 'admin',
      outcome: 'failed',
      suspicious: true,
      reason: opts.reason,
      deviceType: opts.device.deviceType,
      browserInfo: opts.device.browserInfo,
      deviceLabel: opts.device.deviceInfo,
      ipMasked: opts.ipMasked,
      timestamp: nowIso,
    });
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'critical',
      category: 'admin',
      message: lockedNow
        ? `Admin authentication temporarily locked for 15 minutes after repeated failures (${opts.reason}).`
        : `Failed admin authentication attempt (${opts.reason}).`,
      actor: opts.email || 'anonymous',
      ipMasked: opts.ipMasked,
      timestamp: nowIso,
    });
    return lockedNow;
  };

  app.get('/api/admin/auth/diagnostics', requireAdmin, (_req, res) => {
    res.json({
      ok: true,
      ...getAdminEnvDiagnostics(),
    });
  });

  app.get('/api/admin/auth/status', (req: AuthedRequest, res) => {
    const db = loadDb();
    pruneExpiredState(db);
    const rawToken = extractRawToken(req, 'admin');
    const resolved = rawToken ? resolveAdminSessionFromToken(db, rawToken) : null;

    const authenticated = Boolean(resolved?.valid && resolved.admin);
    const adminProfile =
      authenticated && resolved?.admin
        ? {
            id: resolved.admin.id,
            name: resolved.admin.name,
            email: resolved.admin.email,
            mfaEnabled: true,
          }
        : null;

    const smtpConfigured = Boolean(validateHttpsUrl(process.env.SMTP_WEBHOOK_URL));
    res.json({
      authenticated,
      adminProfile,
      pinRequired: true,
      smtpConfigured,
      ...(authenticated ? { diagnostics: getAdminEnvDiagnostics() } : {}),
    });
  });

  app.post('/api/admin/auth/login-step1', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-login-step1:${ip}`, 12, 15 * 60 * 1000)) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'rate_limit',
        message: 'Rate limit exceeded on admin login Step 1.',
        actor: 'admin-gate',
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }

    const effectiveLock = readEffectiveLockout(req, db);
    const lockRemainingMin = getLockoutRemainingMinutes(effectiveLock);
    if (lockRemainingMin > 0) {
      res.status(429).json({
        error: `Admin access is temporarily locked due to repeated failed attempts. Try again in ${lockRemainingMin} minute(s).`,
        locked: true,
      });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const device = buildDeviceDetails(req.body, req);

    if (!email || !password) {
      res.status(400).json({ error: 'Administrator email and password are required.' });
      return;
    }

    const envEmail = getAdminEmail();
    const envPw = getConfiguredAdminPassword();
    const envPwHash = getConfiguredAdminPasswordHash();
    const envPin = getConfiguredAdminPin();
    const envPinHash = getConfiguredAdminPinHash();
    const envPinSalt = getConfiguredAdminPinSalt();
    const expectedEmail = envEmail || db.adminAccount?.email || '';

    const hasEmailConfigured = Boolean(expectedEmail);
    const hasPasswordConfigured = Boolean(envPw || envPwHash || db.adminAccount?.passwordHash);
    const hasPinConfigured = Boolean(envPin || (envPinHash && envPinSalt) || db.adminAccount?.passkeyHash);

    if (!hasEmailConfigured || !hasPasswordConfigured || !hasPinConfigured) {
      const missing: string[] = [];
      if (!hasEmailConfigured) missing.push('ADMIN_EMAIL');
      if (!hasPasswordConfigured) missing.push('ADMIN_PASSWORD');
      if (!hasPinConfigured) missing.push('ADMIN_PIN');
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'admin',
        message: `Admin login attempted while required server secrets are missing (${missing.join(', ')}).`,
        actor: email,
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(503).json({
        error: 'Administrator authentication is not configured on this server.',
      });
      return;
    }

    const emailMatched = constantTimeEqual(email, expectedEmail);

    let passwordValid = false;
    if (emailMatched) {
      if (envPwHash) {
        passwordValid = verifyPasswordBcrypt(password, envPwHash);
      } else if (envPw) {
        passwordValid = constantTimeEqual(password, envPw);
      } else if (db.adminAccount?.passwordHash) {
        passwordValid = verifyPasswordBcrypt(password, db.adminAccount.passwordHash);
      }
    }

    if (!emailMatched || !passwordValid) {
      const lockedNow = recordAdminFailedAttempt(req, res, db, {
        email,
        reason: !emailMatched ? 'Unauthorized email on admin Step 1' : 'Invalid admin password on Step 1',
        device,
        ipMasked,
      });
      saveDb(db);
      if (lockedNow) {
        res.status(429).json({
          error: 'Too many failed login attempts. Admin access locked for 15 minutes.',
          locked: true,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    // Step 1 verified: reset failed counter and issue signed single-use 6-digit PIN challenge (NO session created yet)
    db.adminLockout = { failedAttempts: 0, windowStartAt: 0, lockedUntil: 0 };
    clearLockoutCookie(req, res);
    db.adminPinChallenges = db.adminPinChallenges.filter((c) => !c.used && c.expiresAt > Date.now()).slice(-5);

    const now = Date.now();
    const challengeJti = crypto.randomUUID();
    const challengeToken = signStatelessToken(ADMIN_PIN_TOKEN_PREFIX, {
      jti: challengeJti,
      email: expectedEmail,
      iat: now,
      exp: now + ADMIN_PIN_CHALLENGE_TTL_MS,
    });
    const challengeHash = hashToken(challengeToken);

    db.adminPinChallenges.push({
      id: challengeJti,
      challengeHash,
      adminEmail: expectedEmail,
      ipMasked,
      attempts: 0,
      maxAttempts: ADMIN_LOCKOUT_MAX_ATTEMPTS,
      expiresAt: now + ADMIN_PIN_CHALLENGE_TTL_MS,
      used: false,
      createdAt: new Date(now).toISOString(),
    });
    saveDb(db);

    setPinChallengeCookie(req, res, challengeToken);
    res.json({
      ok: true,
      requiresPin: true,
      pinLength: 6,
      expiresInSeconds: Math.floor(ADMIN_PIN_CHALLENGE_TTL_MS / 1000),
      challengeToken,
    });
  });

  app.post('/api/admin/auth/verify-pin', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-verify-pin:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many PIN verification attempts. Please wait 15 minutes.' });
      return;
    }

    const effectiveLock = readEffectiveLockout(req, db);
    const lockRemainingMin = getLockoutRemainingMinutes(effectiveLock);
    if (lockRemainingMin > 0) {
      clearPinChallengeCookie(req, res);
      res.status(429).json({
        error: `Admin access is temporarily locked. Try again in ${lockRemainingMin} minute(s).`,
        locked: true,
      });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const rawChallenge =
      sanitizeText(req.body?.challengeToken, 1024) || cookies[ADMIN_PIN_CHALLENGE_COOKIE] || '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const device = buildDeviceDetails(req.body, req);

    if (!rawChallenge) {
      res.status(401).json({
        error: 'Your authentication session expired. Please sign in with email and password again.',
      });
      return;
    }

    const now = Date.now();
    const challengeHash = hashToken(rawChallenge);
    const statefulChallenge =
      db.adminPinChallenges.find(
        (c) => c.challengeHash === challengeHash && !c.used && c.expiresAt > now
      ) || null;
    const statelessChallenge = verifyStatelessToken<StatelessAdminChallengePayload>(
      ADMIN_PIN_TOKEN_PREFIX,
      rawChallenge
    );

    const isStatelessValid = Boolean(
      statelessChallenge &&
        typeof statelessChallenge.exp === 'number' &&
        statelessChallenge.exp > now &&
        typeof statelessChallenge.email === 'string' &&
        typeof statelessChallenge.jti === 'string' &&
        !(db.usedAdminChallengeJtis || []).some((u) => u.jti === statelessChallenge.jti) &&
        !db.adminPinChallenges.some((c) => c.id === statelessChallenge.jti && c.used)
    );

    if (!statefulChallenge && !isStatelessValid) {
      clearPinChallengeCookie(req, res);
      res.status(401).json({
        error: 'Your PIN challenge expired or was already used. Please sign in again.',
      });
      return;
    }

    const challengeEmail =
      statefulChallenge?.adminEmail || statelessChallenge?.email || getAdminEmail();
    const challengeId = statefulChallenge?.id || statelessChallenge?.jti || crypto.randomUUID();
    const challengeExp =
      statefulChallenge?.expiresAt || Number(statelessChallenge?.exp) || now + ADMIN_PIN_CHALLENGE_TTL_MS;

    if (!pin) {
      res.status(400).json({ error: 'Please enter your 6-digit Authentication PIN.' });
      return;
    }

    const envPin = getConfiguredAdminPin();
    const envPinHash = getConfiguredAdminPinHash();
    const envPinSalt = getConfiguredAdminPinSalt();
    let pinValid = false;

    if (statefulChallenge?.backupPinHash && statefulChallenge?.backupPinSalt) {
      pinValid = verifySecret(pin, statefulChallenge.backupPinHash, statefulChallenge.backupPinSalt);
    }
    if (!pinValid && envPinHash && envPinSalt) {
      pinValid = verifySecret(pin, envPinHash, envPinSalt);
    }
    if (!pinValid && envPin) {
      pinValid = constantTimeEqual(pin, envPin);
    }
    if (
      !pinValid &&
      !envPin &&
      !(envPinHash && envPinSalt) &&
      db.adminAccount?.passkeyHash &&
      db.adminAccount?.passkeySalt
    ) {
      pinValid = verifySecret(pin, db.adminAccount.passkeyHash, db.adminAccount.passkeySalt);
    }

    if (!pinValid) {
      const priorAttempts = Math.max(
        statefulChallenge?.attempts || 0,
        effectiveLock.failedAttempts || 0
      );
      const nextAttempts = priorAttempts + 1;
      if (statefulChallenge) {
        statefulChallenge.attempts = nextAttempts;
      }
      const lockedNow = recordAdminFailedAttempt(req, res, db, {
        email: challengeEmail,
        reason: `Invalid 2FA Authentication PIN (attempt ${nextAttempts}/${ADMIN_LOCKOUT_MAX_ATTEMPTS})`,
        device,
        ipMasked,
      });
      const remaining = Math.max(0, ADMIN_LOCKOUT_MAX_ATTEMPTS - nextAttempts);
      if (nextAttempts >= ADMIN_LOCKOUT_MAX_ATTEMPTS || lockedNow) {
        if (statefulChallenge) {
          statefulChallenge.used = true;
        }
        db.usedAdminChallengeJtis.push({ jti: challengeId, expiresAt: challengeExp });
        db.adminLockout.lockedUntil = Date.now() + ADMIN_LOCKOUT_DURATION_MS;
        writeLockoutCookie(req, res, db.adminLockout);
        clearPinChallengeCookie(req, res);
        saveDb(db);
        res.status(429).json({
          error: 'Too many incorrect PIN attempts. Admin access temporarily locked for 15 minutes.',
          locked: true,
          attemptsRemaining: 0,
        });
        return;
      }
      saveDb(db);
      res.status(401).json({
        error: `Incorrect Authentication PIN. ${remaining} attempt(s) remaining.`,
        attemptsRemaining: remaining,
      });
      return;
    }

    // Both Step 1 (email/password) and Step 2 (PIN) succeeded
    if (statefulChallenge) {
      statefulChallenge.used = true;
    }
    db.usedAdminChallengeJtis.push({ jti: challengeId, expiresAt: challengeExp });
    db.adminLockout = { failedAttempts: 0, windowStartAt: 0, lockedUntil: 0 };
    clearPinChallengeCookie(req, res);
    clearLockoutCookie(req, res);

    const nowIso = new Date().toISOString();
    const expectedEmail = challengeEmail;
    const admin = ensureAdminAccountHydrated(db, expectedEmail);
    const envPwHash = getConfiguredAdminPasswordHash();
    admin.email = expectedEmail;
    if (envPwHash) {
      admin.passwordHash = envPwHash;
    }
    admin.lastLoginAt = nowIso;
    admin.mfaEnabled = true;

    const sessionJti = crypto.randomUUID();
    const sessionExp = now + ADMIN_SESSION_TTL_MS;
    const rawToken = signStatelessToken(ADMIN_SESSION_TOKEN_PREFIX, {
      jti: sessionJti,
      sub: admin.id,
      role: 'admin',
      email: admin.email,
      sv: admin.sessionVersion,
      iat: now,
      act: now,
      exp: sessionExp,
    });
    const sessionTokenHash = hashToken(rawToken);
    db.sessions.push({
      tokenHash: sessionTokenHash,
      userId: admin.id,
      role: 'admin',
      sessionVersion: admin.sessionVersion,
      rememberMe: false,
      createdAt: now,
      lastActivityAt: now,
      expiresAt: sessionExp,
      deviceType: device.deviceType,
      browserInfo: device.browserInfo,
      deviceLabel: device.deviceInfo,
      ipMasked,
    });
    const adminSessions = db.sessions.filter((s) => s.userId === admin.id && s.role === 'admin');
    if (adminSessions.length > 10) {
      const oldest = adminSessions[0].tokenHash;
      db.sessions = db.sessions.filter((s) => s.tokenHash !== oldest);
    }
    setSessionCookie(req, res, rawToken, ADMIN_SESSION_TTL_MS, 'admin');

    appendLoginActivity(db, {
      id: crypto.randomUUID(),
      userId: admin.id,
      userName: admin.name,
      email: admin.email,
      role: 'admin',
      outcome: 'success',
      deviceType: device.deviceType,
      browserInfo: device.browserInfo,
      deviceLabel: device.deviceInfo,
      ipMasked,
      timestamp: nowIso,
    });
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: admin.id,
      actorEmail: admin.email,
      actorName: admin.name,
      action: 'admin_login',
      changesMade: 'Administrator signed in via Email + Password + Two-Factor Authentication PIN',
      outcome: 'success',
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      ok: true,
      token: rawToken,
      adminProfile: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        mfaEnabled: true,
      },
    });
  });

  app.post('/api/admin/auth/pin-recovery', async (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-pin-recovery:${ip}`, 3, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many PIN recovery requests. Wait 15 minutes.' });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const rawChallenge =
      sanitizeText(req.body?.challengeToken, 1024) || cookies[ADMIN_PIN_CHALLENGE_COOKIE] || '';
    if (!rawChallenge) {
      res.status(401).json({ error: 'Complete email and password verification before requesting PIN recovery.' });
      return;
    }

    const now = Date.now();
    const challengeHash = hashToken(rawChallenge);
    let challenge = db.adminPinChallenges.find(
      (c) => c.challengeHash === challengeHash && !c.used && c.expiresAt > now
    );
    if (!challenge) {
      const stateless = verifyStatelessToken<StatelessAdminChallengePayload>(
        ADMIN_PIN_TOKEN_PREFIX,
        rawChallenge
      );
      if (
        stateless &&
        typeof stateless.exp === 'number' &&
        stateless.exp > now &&
        typeof stateless.email === 'string' &&
        typeof stateless.jti === 'string' &&
        !(db.usedAdminChallengeJtis || []).some((u) => u.jti === stateless.jti)
      ) {
        challenge = {
          id: stateless.jti,
          challengeHash,
          adminEmail: stateless.email,
          ipMasked,
          attempts: 0,
          maxAttempts: ADMIN_LOCKOUT_MAX_ATTEMPTS,
          expiresAt: stateless.exp,
          used: false,
          createdAt: new Date(Number(stateless.iat) || now).toISOString(),
        };
        db.adminPinChallenges.push(challenge);
      }
    }
    if (!challenge) {
      res.status(401).json({ error: 'Your authentication challenge expired. Please sign in again.' });
      return;
    }

    const smtpWebhook = validateHttpsUrl(process.env.SMTP_WEBHOOK_URL);
    if (!smtpWebhook) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'info',
        category: 'admin',
        message: 'Admin PIN recovery requested while SMTP_WEBHOOK_URL is not configured.',
        actor: challenge.adminEmail,
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.json({
        ok: true,
        sent: false,
        message:
          'Automated email relay (SMTP_WEBHOOK_URL) is not configured. Enter your server ADMIN_PIN secret or rotate it in your hosting environment settings.',
      });
      return;
    }

    const backupPin = String(crypto.randomInt(100000, 1000000));
    const { hash, salt } = hashSecret(backupPin);
    challenge.backupPinHash = hash;
    challenge.backupPinSalt = salt;

    let sent = false;
    try {
      const resp = await fetch(smtpWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          to: challenge.adminEmail,
          subject: 'Mana Grocery Admin — Temporary 6-Digit Backup PIN',
          backupPin,
          expiresInMinutes: 5,
        }),
      });
      sent = resp.ok;
    } catch {
      sent = false;
    }

    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'admin',
      message: sent
        ? 'Dispatched temporary single-use 6-digit backup PIN to authorized admin email.'
        : 'Attempted admin backup PIN dispatch via SMTP webhook (delivery failed).',
      actor: challenge.adminEmail,
      ipMasked,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.json({
      ok: true,
      sent,
      message: sent
        ? 'A single-use 6-digit backup PIN has been sent to the authorized administrator email.'
        : 'Unable to send backup PIN via email relay. Use your configured server ADMIN_PIN.',
    });
  });

  app.post('/api/admin/auth/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-forgot:${ip}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many recovery requests. Please wait 15 minutes.' });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const expectedEmail = getAdminEmail() || db.adminAccount?.email || '';
    const smtpWebhook = validateHttpsUrl(process.env.SMTP_WEBHOOK_URL);
    const hasEnvPw = Boolean(getConfiguredAdminPassword() || getConfiguredAdminPasswordHash());

    if (expectedEmail && email === expectedEmail) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'info',
        category: 'admin',
        message: 'Administrator password recovery requested.',
        actor: expectedEmail,
        ipMasked,
        timestamp: new Date().toISOString(),
      });

      if (!hasEnvPw && smtpWebhook && db.adminAccount) {
        const rawToken = generateOpaqueToken();
        db.adminResetChallenges = db.adminResetChallenges.filter((c) => c.userId !== db.adminAccount!.id);
        db.adminResetChallenges.push({
          id: crypto.randomUUID(),
          tokenHash: hashToken(rawToken),
          userId: db.adminAccount.id,
          email: expectedEmail,
          expiresAt: Date.now() + 30 * 60 * 1000,
          used: false,
          createdAt: new Date().toISOString(),
        });
        const resetLink = `${getRequestOrigin(req)}/admin?adminResetToken=${encodeURIComponent(rawToken)}`;
        try {
          await fetch(smtpWebhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              to: expectedEmail,
              name: db.adminAccount.name,
              subject: 'Mana Grocery Admin — Password Reset Link',
              resetLink,
              expiresInMinutes: 30,
            }),
          });
        } catch {
          // do not leak delivery failures
        }
      }
      saveDb(db);
    }

    res.json({
      ok: true,
      smtpConfigured: Boolean(smtpWebhook),
      message: hasEnvPw
        ? 'If authorized, update ADMIN_PASSWORD in your secure server environment variables or contact your system owner.'
        : smtpWebhook
        ? 'If authorized, a time-limited administrator recovery link has been sent via the configured email relay.'
        : 'Automated email relay is not configured on this server. Update ADMIN_PASSWORD in server environment settings to recover admin access.',
    });
  });

  app.post('/api/admin/auth/reset-password', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-reset:${ip}`, 8, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset attempts. Please wait 15 minutes.' });
      return;
    }

    if (getConfiguredAdminPassword() || getConfiguredAdminPasswordHash()) {
      res.status(400).json({
        error: 'Administrator password is managed via server environment variables. Update ADMIN_PASSWORD there.',
      });
      return;
    }

    const token = sanitizeText(req.body?.token, 256);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!token) {
      res.status(400).json({ error: 'Reset token is required.' });
      return;
    }
    const pwCheck = validateStrongPassword(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const tokenHash = hashToken(token);
    const challenge = db.adminResetChallenges.find(
      (c) => c.tokenHash === tokenHash && !c.used && c.expiresAt > Date.now()
    );
    if (!challenge || !db.adminAccount || db.adminAccount.id !== challenge.userId) {
      res.status(400).json({ error: 'Admin password reset link is invalid or expired.' });
      return;
    }

    challenge.used = true;
    db.adminAccount.passwordHash = hashPasswordBcrypt(newPassword);
    db.adminAccount.sessionVersion += 1;
    db.sessions = db.sessions.filter((s) => s.role !== 'admin');

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: db.adminAccount.id,
      actorEmail: db.adminAccount.email,
      actorName: db.adminAccount.name,
      action: 'admin_password_reset',
      changesMade: 'Administrator password rotated via verified recovery token',
      outcome: 'success',
      ipMasked,
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    res.json({ ok: true, message: 'Administrator password updated. Sign in with your new password and PIN.' });
  });

  app.post('/api/admin/auth/logout', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tokenHash = req.authCtx!.session.tokenHash;
    db.revokedAdminTokenHashes = db.revokedAdminTokenHashes || [];
    db.revokedAdminTokenHashes.push({
      hash: tokenHash,
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
    });
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'admin_logout',
      changesMade: 'Administrator signed out securely',
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    clearSessionCookie(req, res, 'admin');
    clearPinChallengeCookie(req, res);
    clearLockoutCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================
  // 6. PROTECTED ADMIN DASHBOARD APIS (RBAC)
  // =========================================================
  app.get('/api/admin/dashboard', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    pruneExpiredState(db);
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const cfg = db.releaseConfig;

    const normalUsers = db.users.filter((u) => u.role === 'user');
    const activeSessionUserIds = new Set(
      db.sessions.filter((s) => s.role === 'user').map((s) => s.userId)
    );

    let activeUsersCount = 0;
    let inactiveUsersCount = 0;
    let suspendedUsersCount = 0;
    let newRegistrations7d = 0;
    let usersOnLatestVersion = 0;
    let usersRequiringUpdates = 0;
    let usersOnUnsupportedVersion = 0;

    const usersList = normalUsers.map((u) => {
      const createdMs = Date.parse(u.createdAt) || 0;
      if (now - createdMs <= sevenDaysMs) {
        newRegistrations7d += 1;
      }

      const lastActMs = Date.parse(u.lastActiveAt || u.lastLoginAt) || 0;
      if (u.status === 'suspended') {
        suspendedUsersCount += 1;
      } else if (u.status === 'inactive') {
        inactiveUsersCount += 1;
      } else if (activeSessionUserIds.has(u.id) || now - lastActMs <= sevenDaysMs) {
        activeUsersCount += 1;
      } else {
        inactiveUsersCount += 1;
      }

      const summary = serializeAdminManagedUser(u, db);
      if (summary.updateStatus === 'up_to_date') {
        usersOnLatestVersion += 1;
      } else {
        usersRequiringUpdates += 1;
      }
      if (compareSemver(summary.installedVersion, cfg.minSupportedVersion) < 0) {
        usersOnUnsupportedVersion += 1;
      }

      return summary;
    });

    const versionDistribution: Record<string, number> = {};
    const platformCounts: Record<string, number> = {};
    const trackedDevices = Object.values(db.deviceReports).map((rep) => {
      versionDistribution[rep.version] = (versionDistribution[rep.version] || 0) + 1;
      platformCounts[rep.deviceType] = (platformCounts[rep.deviceType] || 0) + 1;
      return rep;
    });

    const installations = Object.values(db.downloadStats.records).sort(
      (a, b) => Date.parse(b.installedAt) - Date.parse(a.installedAt)
    );

    const activeSessions = db.sessions.map((s) => {
      const actor =
        s.role === 'admin'
          ? db.adminAccount
          : normalUsers.find((usr) => usr.id === s.userId) || null;
      return {
        sessionPrefix: s.tokenHash.slice(0, 12),
        userId: s.userId,
        userName: actor?.name || 'Unknown',
        email: actor?.email || 'N/A',
        role: s.role,
        rememberMe: Boolean(s.rememberMe),
        deviceType: s.deviceType,
        browserInfo: s.browserInfo,
        ipMasked: s.ipMasked,
        createdAt: new Date(s.createdAt).toISOString(),
        lastActivityAt: new Date(s.lastActivityAt).toISOString(),
        expiresAt: new Date(s.expiresAt).toISOString(),
      };
    });

    const httpsActive = isHttpsRequest(req) || process.env.NODE_ENV !== 'production';
    const sessionSecretEnv = isSessionSecretFromEnv();
    const firebaseStatus = readFirebaseConfigStatus();
    const storageMode = getDbStorageMode();
    const smtpConfigured = Boolean(validateHttpsUrl(process.env.SMTP_WEBHOOK_URL));
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const adminMfaEnabled =
      Boolean(getConfiguredAdminMfaKey()) ||
      Boolean(getConfiguredAdminPinHash() && getConfiguredAdminPinSalt()) ||
      Boolean(db.adminAccount?.mfaEnabled);
    const criticalEventsCount = db.securityEvents.filter((ev) => ev.severity === 'critical').length;
    const failedLoginsCount = db.loginActivity.filter((l) => l.outcome !== 'success').length;

    const securityChecks = [
      {
        id: 'app-security',
        label: 'HTTPS & Transport Security',
        status: httpsActive ? 'secure' : 'critical',
        statusText: httpsActive ? 'Active' : 'Critical — HTTPS Required',
        detail: httpsActive
          ? 'Security headers (nosniff, Referrer-Policy, Permissions-Policy) and XSS-safe bindings enforced.'
          : 'Production traffic is not served over HTTPS.',
      },
      {
        id: 'api-security',
        label: 'API Protection & Rate Limiting',
        status: 'secure',
        statusText: 'Active',
        detail: `CSRF origin validation, strict RBAC, 512kb request cap, and sliding-window rate limiter (${db.systemSettings.rateLimitMaxPerWindow}/15m) enabled.`,
      },
      {
        id: 'auth-status',
        label: 'Authentication Status (User bcrypt + Admin MFA)',
        status: adminMfaEnabled ? 'secure' : 'warning',
        statusText: adminMfaEnabled ? 'Secure (MFA Active)' : 'Warning — Admin MFA Not Set',
        detail:
          'User passwords hashed with bcrypt (cost 12); admin login protected by separate credential store and MFA security passkey.',
      },
      {
        id: 'session-security',
        label: 'Session Security & Secret Key',
        status: sessionSecretEnv ? 'secure' : 'warning',
        statusText: sessionSecretEnv ? 'Secure' : 'Warning — Ephemeral SESSION_SECRET',
        detail: sessionSecretEnv
          ? 'HttpOnly cookies & HMAC-SHA256 tokens signed with environment SESSION_SECRET.'
          : 'Using runtime fallback SESSION_SECRET. Configure SESSION_SECRET in server environment for persistent sessions.',
      },
      {
        id: 'database-security',
        label: 'Database Security Status',
        status: storageMode === 'serverless-tmp' ? 'warning' : firebaseStatus.configured ? 'secure' : 'not_configured',
        statusText:
          storageMode === 'serverless-tmp'
            ? 'Serverless Ephemeral Store (/tmp)'
            : firebaseStatus.configured
            ? 'Active (Local Atomic Store + Firestore Rules)'
            : 'Local Store Active',
        detail:
          storageMode === 'serverless-tmp'
            ? 'Running on serverless compute (/tmp store); connect external DB or persistent storage for cross-instance persistence.'
            : firebaseStatus.configured
            ? `Server store isolated in .data/; Firestore rules enforced on project ${firebaseStatus.projectId}.`
            : 'Server store runs locally in .data/; external Firestore database is Not Configured.',
      },
      {
        id: 'smtp-email',
        label: 'Email Password Reset Relay (SMTP_WEBHOOK_URL)',
        status: smtpConfigured ? 'secure' : 'not_configured',
        statusText: smtpConfigured ? 'Configured' : 'Not Configured',
        detail: smtpConfigured
          ? 'Automated password reset emails enabled via configured HTTPS relay.'
          : 'SMTP_WEBHOOK_URL is Not Configured; reset tokens use admin-assisted or preview link fallback.',
      },
    ];

    const overallSecurityStatus = !httpsActive || criticalEventsCount > 5
      ? 'critical'
      : !sessionSecretEnv || !adminMfaEnabled
      ? 'warning'
      : 'secure';
    const overallSecurityLabel =
      overallSecurityStatus === 'critical'
        ? 'Critical Action Needed'
        : overallSecurityStatus === 'warning'
        ? 'Warning (Check Env Keys)'
        : 'All Core Protections Active';

    const envSecrets = [
      {
        id: 'env-session-secret',
        name: 'SESSION_SECRET',
        description: 'HMAC-SHA256 token signing & AES-256-GCM vault key',
        scope: 'env',
        configured: sessionSecretEnv,
        maskedPreview: sessionSecretEnv
          ? maskSecretValue(process.env.SESSION_SECRET)
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: new Date().toISOString(),
        rotationCount: 0,
      },
      {
        id: 'env-admin-password',
        name: 'ADMIN_PASSWORD',
        description: 'Environment-configured administrator gate password',
        scope: 'env',
        configured: Boolean(getConfiguredAdminPassword() || getConfiguredAdminPasswordHash()),
        maskedPreview: getConfiguredAdminPassword()
          ? '•••••••• (Env Configured)'
          : getConfiguredAdminPasswordHash()
          ? '•••••••• (Bcrypt Env Hash)'
          : db.adminAccount?.passwordHash
          ? '•••••••• (Bcrypt Store)'
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-admin-pin',
        name: 'ADMIN_PIN / ADMIN_MFA_KEY',
        description: 'Two-factor 6-digit authentication PIN for Admin login',
        scope: 'env',
        configured: Boolean(
          getConfiguredAdminPin() || (getConfiguredAdminPinHash() && getConfiguredAdminPinSalt())
        ),
        maskedPreview: getConfiguredAdminPin()
          ? '•••••• (Env Configured)'
          : getConfiguredAdminPinHash() && getConfiguredAdminPinSalt()
          ? '•••••• (Hashed Env PIN)'
          : db.adminAccount?.passkeyHash
          ? '•••••• (Stored PIN)'
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-admin-email',
        name: 'ADMIN_EMAIL',
        description: 'Authorized administrator identity permitted on /admin',
        scope: 'env',
        configured: Boolean(process.env.ADMIN_EMAIL?.trim()) || Boolean(db.adminAccount?.email),
        maskedPreview: (process.env.ADMIN_EMAIL?.trim() || db.adminAccount?.email)
          ? maskEmailPreview(process.env.ADMIN_EMAIL?.trim() || db.adminAccount?.email || '')
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-smtp-webhook',
        name: 'SMTP_WEBHOOK_URL',
        description: 'HTTPS relay webhook for automated password reset emails',
        scope: 'env',
        configured: smtpConfigured,
        maskedPreview: smtpConfigured
          ? maskSecretValue(process.env.SMTP_WEBHOOK_URL)
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-gemini-key',
        name: 'GEMINI_API_KEY',
        description: 'Server-side AI integration key (never exposed to browser)',
        scope: 'env',
        configured: geminiConfigured,
        maskedPreview: geminiConfigured
          ? maskSecretValue(process.env.GEMINI_API_KEY)
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
    ];

    const vaultSecrets = db.vaultSecrets.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      scope: 'vault',
      configured: s.configured,
      maskedPreview: s.configured ? s.maskedPreview : 'Not Configured',
      lastRotatedAt: s.lastRotatedAt,
      lastAccessedAt: s.lastAccessedAt,
      rotationCount: s.rotationCount,
    }));

    const fileMeta = readAuthoritativeVersionMeta();
    const effectiveLatestVersion =
      cfg.publishedBy === 'system' || compareSemver(fileMeta.version, cfg.currentVersion) > 0
        ? fileMeta.version
        : cfg.currentVersion;

    res.json({
      overview: {
        totalUsers: normalUsers.length,
        activeUsers: activeUsersCount,
        inactiveUsers: inactiveUsersCount,
        suspendedUsers: suspendedUsersCount,
        newRegistrations7d,
        totalActiveSessions: activeSessions.length,
        totalDownloads: db.downloadStats.totalDownloads,
        pwaInstalls: db.downloadStats.pwaInstalls,
        apkDownloads: db.downloadStats.apkDownloads,
        usersOnLatestVersion,
        usersRequiringUpdates,
        usersOnUnsupportedVersion,
        currentApplicationVersion: fileMeta.version || CLIENT_APP_VERSION,
        previousApplicationVersion: cfg.previousVersion || fileMeta.previousVersion,
        latestAvailableVersion: effectiveLatestVersion,
        androidApkVersion: cfg.androidApkVersion || fileMeta.androidApkVersion,
        buildNumber: cfg.buildNumber || fileMeta.buildNumber,
        commit: cfg.commit || fileMeta.commit,
        deploymentStatus: cfg.deploymentStatus || fileMeta.deploymentStatus,
        minSupportedVersion: cfg.minSupportedVersion,
        overallSecurityStatus,
        overallSecurityLabel,
        lastUpdateDate: cfg.publishedAt || fileMeta.releaseDate,
        failedLoginsCount,
        criticalSecurityAlertsCount: criticalEventsCount,
      },
      tracker: {
        versionDistribution,
        platformCounts,
        totalTrackedDevices: trackedDevices.length,
        installations: installations.slice(0, 120),
        trackedDevices: trackedDevices.slice(0, 120),
      },
      users: usersList,
      loginActivity: db.loginActivity.slice(0, 150),
      activeSessions,
      securityChecks,
      securityEvents: db.securityEvents.slice(0, 150),
      secrets: [...envSecrets, ...vaultSecrets],
      releaseConfig: {
        ...cfg,
        currentVersion: effectiveLatestVersion,
        previousVersion: cfg.previousVersion || fileMeta.previousVersion,
        androidApkVersion: cfg.androidApkVersion || fileMeta.androidApkVersion,
        buildNumber: cfg.buildNumber || fileMeta.buildNumber,
        commit: cfg.commit || fileMeta.commit,
        deploymentStatus: cfg.deploymentStatus || fileMeta.deploymentStatus,
      },
      notificationsFeed: db.notificationsFeed,
      notificationChannelStatus: {
        inAppBanner: true,
        smtpEmailRelay: smtpConfigured,
      },
      adminAuditLogs: db.adminAuditLogs.slice(0, 150),
      systemSettings: db.systemSettings,
    });
  });

  app.get('/api/admin/users', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    pruneExpiredState(db);

    const search = sanitizeText(req.query.search, 100).toLowerCase();
    const rawStatus = sanitizeText(req.query.status, 24);
    const statusFilter =
      rawStatus === 'blocked' ? 'suspended' : rawStatus;
    const regWindow = sanitizeText(req.query.regWindow, 16) || 'all';
    const versionFilter = sanitizeText(req.query.version, 24) || 'all';
    const deviceFilter = sanitizeText(req.query.device, 24) || 'all';
    const updateFilter = sanitizeText(req.query.updateStatus, 32) || 'all';

    const pageRaw = Number(req.query.page);
    const pageSizeRaw = Number(req.query.pageSize);
    const pageSize = Number.isFinite(pageSizeRaw)
      ? Math.min(50, Math.max(5, Math.round(pageSizeRaw)))
      : 12;

    const normalUsers = db.users.filter((u) => u.role === 'user');
    const serializedAll = normalUsers.map((u) => serializeAdminManagedUser(u, db));
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const versionCounts: Record<string, number> = {};
    let activeUsers = 0;
    let inactiveUsers = 0;
    let blockedUsers = 0;
    let newRegistrations7d = 0;

    for (const u of serializedAll) {
      if (now - (Date.parse(u.createdAt) || 0) <= sevenDaysMs) {
        newRegistrations7d += 1;
      }
      if (u.status === 'suspended') blockedUsers += 1;
      else if (u.status === 'inactive') inactiveUsers += 1;
      else activeUsers += 1;

      const ver = u.installedVersion || CLIENT_APP_VERSION;
      versionCounts[ver] = (versionCounts[ver] || 0) + 1;
    }

    const filtered = serializedAll
      .filter((u) => {
        if (
          statusFilter &&
          statusFilter !== 'all' &&
          u.status !== statusFilter
        ) {
          return false;
        }
        if (deviceFilter !== 'all' && u.deviceDetails?.deviceType !== deviceFilter) {
          return false;
        }
        if (updateFilter !== 'all' && u.updateStatus !== updateFilter) {
          return false;
        }
        if (versionFilter !== 'all' && u.installedVersion !== versionFilter) {
          return false;
        }
        if (regWindow === '7d' || regWindow === '30d') {
          const days = regWindow === '7d' ? 7 : 30;
          const createdMs = Date.parse(u.createdAt) || 0;
          if (now - createdMs > days * 24 * 60 * 60 * 1000) return false;
        }
        if (search) {
          return (
            u.name.toLowerCase().includes(search) ||
            u.email.toLowerCase().includes(search) ||
            u.id.toLowerCase().includes(search)
          );
        }
        return true;
      })
      .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Number.isFinite(pageRaw)
      ? Math.min(totalPages, Math.max(1, Math.round(pageRaw)))
      : 1;
    const start = (page - 1) * pageSize;
    const users = filtered.slice(start, start + pageSize);

    res.json({
      users,
      total,
      page,
      pageSize,
      totalPages,
      summary: {
        totalUsers: serializedAll.length,
        activeUsers,
        inactiveUsers,
        blockedUsers,
        newRegistrations7d,
        versionCounts,
        availableVersions: Object.keys(versionCounts).sort(compareSemver).reverse(),
      },
    });
  });

  app.get('/api/admin/users/:userId', requireAdmin, (req: AuthedRequest, res) => {
    const userId = sanitizeText(req.params.userId, 80);
    const db = loadDb();
    const target = db.users.find((u) => u.id === userId && u.role === 'user');
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const nowMs = Date.now();
    const recentSameAudit = db.adminAuditLogs.find(
      (a) =>
        a.adminId === req.authCtx!.adminId &&
        a.action === 'user_record_viewed' &&
        a.targetUserId === target.id &&
        nowMs - (Date.parse(a.timestamp) || 0) < 3000
    );
    if (!recentSameAudit) {
      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        adminId: req.authCtx!.adminId,
        actorEmail: req.authCtx!.actorEmail,
        actorName: req.authCtx!.actorName,
        action: 'user_record_viewed',
        targetUserId: target.id,
        affectedUser: target.email,
        changesMade: `Accessed user account details (${target.id})`,
        outcome: 'success',
        ipMasked: maskIpAddress(getClientIp(req)),
        timestamp: new Date(nowMs).toISOString(),
      });
      saveDb(db);
    }

    const loginHistory = db.loginActivity
      .filter((l) => l.userId === target.id || l.email === target.email)
      .slice(0, 30);

    res.json({
      user: serializeAdminManagedUser(target, db),
      loginHistory,
      passwordSecurityNotice: 'Password protected – not accessible to administrators.',
    });
  });

  app.get('/api/admin/users/:userId/activity', requireAdmin, (req: AuthedRequest, res) => {
    const userId = sanitizeText(req.params.userId, 80);
    const db = loadDb();
    const target = db.users.find((u) => u.id === userId && u.role === 'user');
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const typeFilter = sanitizeText(req.query.type, 40) || 'all';
    const pageRaw = Number(req.query.page);
    const pageSizeRaw = Number(req.query.pageSize);
    const pageSize = Number.isFinite(pageSizeRaw)
      ? Math.min(100, Math.max(5, Math.round(pageSizeRaw)))
      : 20;

    const allUserActivities = (db.userActivities || []).filter(
      (entry) => entry.userId === target.id
    );
    const typeCounts: Record<string, number> = {};
    for (const entry of allUserActivities) {
      typeCounts[entry.type] = (typeCounts[entry.type] || 0) + 1;
    }

    const filtered =
      typeFilter !== 'all'
        ? allUserActivities.filter((entry) => entry.type === typeFilter)
        : allUserActivities;

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Number.isFinite(pageRaw)
      ? Math.min(totalPages, Math.max(1, Math.round(pageRaw)))
      : 1;
    const start = (page - 1) * pageSize;
    const activities = filtered.slice(start, start + pageSize);

    const nowMs = Date.now();
    const recentSameAudit = db.adminAuditLogs.find(
      (a) =>
        a.adminId === req.authCtx!.adminId &&
        a.action === 'user_activity_viewed' &&
        a.targetUserId === target.id &&
        nowMs - (Date.parse(a.timestamp) || 0) < 3000
    );
    if (!recentSameAudit && page === 1) {
      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        adminId: req.authCtx!.adminId,
        actorEmail: req.authCtx!.actorEmail,
        actorName: req.authCtx!.actorName,
        action: 'user_activity_viewed',
        targetUserId: target.id,
        affectedUser: target.email,
        changesMade: `Inspected user activity history (${target.id}${typeFilter !== 'all' ? `, filter: ${typeFilter}` : ''})`,
        outcome: 'success',
        ipMasked: maskIpAddress(getClientIp(req)),
        timestamp: new Date(nowMs).toISOString(),
      });
      saveDb(db);
    }

    res.json({
      userId: target.id,
      activities,
      total,
      page,
      pageSize,
      totalPages,
      typeCounts,
    });
  });

  // Protect user activity records against unauthorized editing or deletion by anyone
  app.all('/api/admin/users/:userId/activity/:activityId?', requireAdmin, (_req, res) => {
    res.status(403).json({
      error: 'Activity records are immutable audit logs and cannot be modified or deleted.',
    });
  });

  app.post('/api/admin/users', requireAdmin, (req: AuthedRequest, res) => {
    const name = sanitizeText(req.body?.name, 80);
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const status: UserAccountStatus = normalizeUserStatusInput(req.body?.status);

    if (name.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!email) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    const pwCheck = validateStrongPassword(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }

    const db = loadDb();
    if (email === getAdminEmail() || db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    const user: ServerUser = {
      id: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      name,
      email,
      passwordHash: hashPasswordBcrypt(password),
      avatarUrl: '',
      role: 'user',
      status,
      emailVerified: true,
      inactivityTimeoutMinutes: db.systemSettings.userSessionTimeoutMinutes || 60,
      sessionVersion: 1,
      notificationPrefs: { updates: true, announcements: true, pushEnabled: false },
      createdAt: nowIso,
      lastLoginAt: '',
      lastLogoutAt: '',
      lastActiveAt: nowIso,
      lastSyncedAt: '',
      loginMethod: 'Admin Created',
      loginCount: 0,
      failedLoginCount: 0,
      deviceDetails: {
        deviceType: 'Desktop',
        osInfo: 'Admin Provisioned',
        browserInfo: 'Not signed in yet',
        deviceInfo: 'Provisioned by administrator',
        installStatus: 'Browser Visit',
      },
      appDetails: {
        installedVersion: CLIENT_APP_VERSION,
        lastVersionDetectedAt: nowIso,
        lastActivityAt: nowIso,
      },
      versionHistory: [
        {
          version: CLIENT_APP_VERSION,
          detectedAt: nowIso,
          note: 'Account created by administrator',
        },
      ],
    };

    db.users.push(user);
    logUserActivity(db, user, {
      type: 'account_created',
      action: 'Account created',
      details: `Account provisioned by administrator (${req.authCtx!.actorEmail}) with status ${
        status === 'suspended' ? 'Blocked' : status
      }`,
      ipMasked,
      timestamp: nowIso,
    });
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'user_created',
      targetUserId: user.id,
      affectedUser: user.email,
      changesMade: `Created user ${user.name} (${user.email}) with status ${
        status === 'suspended' ? 'blocked' : status
      }`,
      outcome: 'success',
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);
    res.status(201).json({ ok: true, userId: user.id });
  });

  app.patch('/api/admin/users/:userId', requireAdmin, (req: AuthedRequest, res) => {
    const userId = sanitizeText(req.params.userId, 80);
    const db = loadDb();
    const target = db.users.find((u) => u.id === userId && u.role === 'user');
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ipMasked = maskIpAddress(getClientIp(req));
    const changes: string[] = [];
    if (typeof req.body?.name === 'string') {
      const nextName = sanitizeText(req.body.name, 80);
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (nextName !== target.name) {
        changes.push(`name "${target.name}" -> "${nextName}"`);
        target.name = nextName;
      }
    }

    if (typeof req.body?.email === 'string') {
      const nextEmail = normalizeEmail(req.body.email);
      if (!nextEmail) {
        res.status(400).json({ error: 'Invalid email address.' });
        return;
      }
      if (nextEmail !== target.email) {
        if (
          nextEmail === getAdminEmail() ||
          (db.adminAccount && nextEmail === db.adminAccount.email) ||
          db.users.some((u) => u.id !== target.id && u.email === nextEmail)
        ) {
          res.status(409).json({ error: 'Another account already uses that email.' });
          return;
        }
        changes.push(`email "${target.email}" -> "${nextEmail}"`);
        target.email = nextEmail;
      }
    }

    if (typeof req.body?.status === 'string') {
      const prevStatus = target.status;
      const nextStatus = normalizeUserStatusInput(req.body.status);
      const reason = sanitizeText(req.body?.statusReason, 200);
      const formatLabel = (st: UserAccountStatus) =>
        st === 'suspended' ? 'Blocked' : st === 'inactive' ? 'Inactive' : 'Active';
      if (nextStatus !== target.status || reason) {
        changes.push(`status ${formatLabel(prevStatus)} -> ${formatLabel(nextStatus)}`);
        target.status = nextStatus;
        target.statusReason =
          nextStatus === 'active'
            ? ''
            : reason || `Marked ${formatLabel(nextStatus).toLowerCase()} by admin`;
        if (nextStatus !== 'active') {
          target.sessionVersion += 1;
          db.revokedUserVersions[target.id] = target.sessionVersion;
          db.sessions = db.sessions.filter((s) => !(s.userId === target.id && s.role === 'user'));
        }
        if (prevStatus !== nextStatus) {
          logUserActivity(db, target, {
            type: 'status_changed',
            action: 'Account status changed',
            details: `Account status changed from ${formatLabel(prevStatus)} to ${formatLabel(
              nextStatus
            )}${reason ? ` (${reason})` : ''}`,
            ipMasked,
            timestamp: nowIso,
          });
        }
      }
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'user_updated',
      targetUserId: target.id,
      affectedUser: target.email,
      changesMade: changes.length > 0 ? changes.join('; ') : 'Updated user details',
      outcome: 'success',
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.post(
    '/api/admin/users/:userId/reset-password',
    requireAdmin,
    async (req: AuthedRequest, res) => {
      const userId = sanitizeText(req.params.userId, 80);
      const db = loadDb();
      const target = db.users.find((u) => u.id === userId && u.role === 'user');
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const dispatch = await createAndMaybeDispatchResetLink(db, target, req);
      const nowIso = new Date().toISOString();
      const ipMasked = maskIpAddress(getClientIp(req));
      logUserActivity(db, target, {
        type: 'password_reset',
        action: 'Password reset initiated',
        details: dispatch.emailSent
          ? 'Administrator dispatched password reset email'
          : 'Administrator generated a 30-minute single-use password reset link',
        ipMasked,
        timestamp: nowIso,
      });
      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        adminId: req.authCtx!.adminId,
        actorEmail: req.authCtx!.actorEmail,
        actorName: req.authCtx!.actorName,
        action: 'admin_initiated_password_reset',
        targetUserId: target.id,
        affectedUser: target.email,
        changesMade: dispatch.emailSent
          ? 'Sent password reset email to user'
          : 'Generated 30-minute single-use password reset link',
        outcome: 'success',
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);

      res.json({
        ok: true,
        emailDeliveryConfigured: dispatch.emailDeliveryConfigured,
        emailSent: dispatch.emailSent,
        resetLink: dispatch.resetLink,
      });
    }
  );

  app.delete('/api/admin/users/:userId', requireAdmin, (req: AuthedRequest, res) => {
    const userId = sanitizeText(req.params.userId, 80);
    const db = loadDb();
    const target = db.users.find((u) => u.id === userId && u.role === 'user');
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    db.revokedUserVersions[target.id] = Number.MAX_SAFE_INTEGER;
    db.users = db.users.filter((u) => u.id !== target.id);
    db.sessions = db.sessions.filter((s) => !(s.userId === target.id && s.role === 'user'));
    db.resetChallenges = db.resetChallenges.filter((c) => c.userId !== target.id);
    delete db.userLists[target.id];

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'user_deleted',
      targetUserId: target.id,
      affectedUser: target.email,
      changesMade: `Permanently deleted user ${target.name} (${target.email}) and isolated data`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.post(
    '/api/admin/users/:userId/revoke-sessions',
    requireAdmin,
    (req: AuthedRequest, res) => {
      const userId = sanitizeText(req.params.userId, 80);
      const db = loadDb();
      const target = db.users.find((u) => u.id === userId && u.role === 'user');
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      target.sessionVersion += 1;
      db.revokedUserVersions[target.id] = target.sessionVersion;
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => !(s.userId === target.id && s.role === 'user'));
      const revokedCount = before - db.sessions.length;

      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        adminId: req.authCtx!.adminId,
        actorEmail: req.authCtx!.actorEmail,
        actorName: req.authCtx!.actorName,
        action: 'sessions_revoked',
        targetUserId: target.id,
        affectedUser: target.email,
        changesMade: `Force terminated ${revokedCount} active session(s)`,
        outcome: 'success',
        ipMasked: maskIpAddress(getClientIp(req)),
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.json({ ok: true, revokedCount });
    }
  );

  app.delete('/api/admin/sessions/:sessionPrefix', requireAdmin, (req: AuthedRequest, res) => {
    const prefix = sanitizeText(req.params.sessionPrefix, 24);
    const db = loadDb();
    const targetSession = db.sessions.find((s) => s.tokenHash.startsWith(prefix));
    if (!targetSession) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    if (targetSession.tokenHash === req.authCtx!.session.tokenHash) {
      res.status(400).json({ error: 'Use Logout to end your own active admin session.' });
      return;
    }
    if (targetSession.role === 'user') {
      db.revokedUserTokenHashes.push({
        hash: targetSession.tokenHash,
        expiresAt: targetSession.expiresAt || Date.now() + REMEMBER_ME_TTL_MS,
      });
      if (targetSession.jti) {
        db.revokedUserTokenHashes.push({
          hash: hashToken(targetSession.jti),
          expiresAt: targetSession.expiresAt || Date.now() + REMEMBER_ME_TTL_MS,
        });
      }
    } else {
      db.revokedAdminTokenHashes.push({
        hash: targetSession.tokenHash,
        expiresAt: targetSession.expiresAt || Date.now() + ADMIN_SESSION_TTL_MS,
      });
    }
    db.sessions = db.sessions.filter((s) => s.tokenHash !== targetSession.tokenHash);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'session_terminated',
      affectedUser: targetSession.userId,
      changesMade: `Terminated session (${prefix}) on ${targetSession.deviceLabel}`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.put('/api/admin/releases', requireAdmin, (req: AuthedRequest, res) => {
    const currentVersion = sanitizeText(req.body?.currentVersion, 24);
    const minSupportedVersion = sanitizeText(req.body?.minSupportedVersion, 24);
    const androidApkRaw = sanitizeText(req.body?.androidApkVersion, 24);
    const isMandatory = Boolean(req.body?.isMandatory);
    const mandatoryReason = sanitizeText(req.body?.mandatoryReason, 300);
    const releaseNotesEn = sanitizeText(req.body?.releaseNotesEn, 1000);
    const releaseNotesTe = sanitizeText(req.body?.releaseNotesTe, 1000);
    const announcementTitle = sanitizeText(req.body?.announcementTitle, 140);
    const announcementBody = sanitizeText(req.body?.announcementBody, 500);
    const apkRaw = sanitizeText(req.body?.apkDownloadUrl, 500);
    const apkDownloadUrl = apkRaw ? validateHttpsUrl(apkRaw) : '';
    const iosRaw = sanitizeText(req.body?.iosStoreUrl, 500);
    const iosStoreUrl = iosRaw ? validateHttpsUrl(iosRaw) : '';
    const apkSha256 = sanitizeText(req.body?.apkSha256, 80);

    if (!isValidSemver(currentVersion) || !isValidSemver(minSupportedVersion)) {
      res.status(400).json({ error: 'Versions must use SemVer format (e.g., 2.2.0).' });
      return;
    }
    if (androidApkRaw && !isValidSemver(androidApkRaw)) {
      res.status(400).json({ error: 'Android APK version must use SemVer format (e.g., 2.0.1).' });
      return;
    }
    if (compareSemver(minSupportedVersion, currentVersion) > 0) {
      res.status(400).json({
        error: 'Minimum supported version cannot be higher than the latest version.',
      });
      return;
    }
    if (apkRaw && !apkDownloadUrl) {
      res.status(400).json({ error: 'APK / Play Store download link must be a valid public HTTPS URL.' });
      return;
    }
    if (iosRaw && !iosStoreUrl) {
      res.status(400).json({ error: 'iOS App Store link must be a valid public HTTPS URL.' });
      return;
    }
    if (!isValidSha256(apkSha256)) {
      res.status(400).json({ error: 'APK SHA-256 checksum must be 64 hexadecimal characters.' });
      return;
    }

    const db = loadDb();
    const nowIso = new Date().toISOString();
    const prev = db.releaseConfig;
    const previousVersion =
      compareSemver(currentVersion, prev.currentVersion) !== 0
        ? prev.currentVersion
        : prev.previousVersion || '2.0.0';

    db.releaseConfig = {
      currentVersion,
      previousVersion,
      androidApkVersion: androidApkRaw || prev.androidApkVersion || '2.0.1',
      buildNumber: (prev.buildNumber || 1) + 1,
      commit: prev.commit || 'manual',
      deploymentStatus: 'custom_release',
      minSupportedVersion,
      isMandatory,
      mandatoryReason,
      releaseNotesEn,
      releaseNotesTe,
      announcementTitle,
      announcementBody,
      apkDownloadUrl,
      apkSha256: apkSha256.toLowerCase(),
      iosStoreUrl,
      publishedAt: nowIso,
      publishedBy: req.authCtx!.actorEmail,
    };

    if (req.body?.publishNotification) {
      db.notificationsFeed.unshift({
        id: crypto.randomUUID(),
        type: isMandatory ? 'mandatory_update' : 'optional_update',
        version: currentVersion,
        title: isMandatory
          ? `Security Update Required (v${currentVersion})`
          : `New Update Available (v${currentVersion})`,
        body:
          releaseNotesEn ||
          'A new version of Mana Grocery is available with improvements and security fixes.',
        createdAt: nowIso,
      });
      db.notificationsFeed = db.notificationsFeed.slice(0, 50);
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'publish_release',
      changesMade: `Published v${currentVersion} (APK v${db.releaseConfig.androidApkVersion}, min v${minSupportedVersion}, ${isMandatory ? 'Mandatory' : 'Optional'})`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    saveDb(db);
    res.json({ ok: true, releaseConfig: db.releaseConfig });
  });

  app.post('/api/admin/notifications', requireAdmin, (req: AuthedRequest, res) => {
    const title = sanitizeText(req.body?.title, 140);
    const body = sanitizeText(req.body?.body, 500);
    const allowedTypes: BroadcastNotificationType[] = [
      'optional_update',
      'mandatory_update',
      'security_alert',
      'maintenance',
      'announcement',
      'user_message',
    ];
    const type: BroadcastNotificationType = allowedTypes.includes(req.body?.type)
      ? req.body.type
      : 'announcement';

    if (title.length < 3 || body.length < 5) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }

    const db = loadDb();
    const nowIso = new Date().toISOString();
    const event = {
      id: crypto.randomUUID(),
      type,
      version: db.releaseConfig.currentVersion,
      title,
      body,
      createdAt: nowIso,
    };
    db.notificationsFeed.unshift(event);
    db.notificationsFeed = db.notificationsFeed.slice(0, 50);

    if (type === 'announcement' || type === 'security_alert' || type === 'maintenance') {
      db.releaseConfig.announcementTitle = title;
      db.releaseConfig.announcementBody = body;
      db.releaseConfig.publishedAt = nowIso;
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'publish_notification',
      changesMade: `Broadcasted ${type}: "${title}"`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    saveDb(db);
    res.status(201).json({ ok: true, event });
  });

  app.delete('/api/admin/notifications/:id', requireAdmin, (req: AuthedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const db = loadDb();
    db.notificationsFeed = db.notificationsFeed.filter((n) => n.id !== id);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'delete_notification',
      changesMade: `Deleted notification ${id}`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/secrets/:secretId/rotate', requireAdmin, (req: AuthedRequest, res) => {
    const secretId = sanitizeText(req.params.secretId, 80);
    const customValue = typeof req.body?.value === 'string' ? req.body.value.trim() : '';
    const db = loadDb();
    const secret = db.vaultSecrets.find((s) => s.id === secretId);
    if (!secret) {
      res.status(404).json({ error: 'Managed vault secret not found.' });
      return;
    }

    const nextPlain =
      customValue.length >= 12 ? customValue.slice(0, 256) : `mg_${generateOpaqueToken()}`;
    const encrypted = encryptVaultSecret(nextPlain);
    const nowIso = new Date().toISOString();

    secret.encryptedCipher = encrypted.cipher;
    secret.iv = encrypted.iv;
    secret.authTag = encrypted.authTag;
    secret.configured = true;
    secret.maskedPreview = maskSecretValue(nextPlain);
    secret.lastRotatedAt = nowIso;
    secret.lastAccessedAt = nowIso;
    secret.rotationCount += 1;

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'secret_rotated',
      changesMade: `Rotated backend vault secret ${secret.name} (#${secret.rotationCount})`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'secrets',
      message: `Vault secret ${secret.name} rotated by admin`,
      actor: req.authCtx!.actorEmail,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      ok: true,
      secret: {
        id: secret.id,
        name: secret.name,
        maskedPreview: secret.maskedPreview,
        configured: secret.configured,
        lastRotatedAt: secret.lastRotatedAt,
        rotationCount: secret.rotationCount,
      },
    });
  });

  app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const userTimeout = Number(req.body?.userSessionTimeoutMinutes);
    const adminTimeout = Number(req.body?.adminSessionTimeoutMinutes);
    const rateLimitMax = Number(req.body?.rateLimitMaxPerWindow);

    if (Number.isFinite(userTimeout) && userTimeout >= 5 && userTimeout <= 1440) {
      db.systemSettings.userSessionTimeoutMinutes = Math.round(userTimeout);
    }
    if (Number.isFinite(adminTimeout) && adminTimeout >= 5 && adminTimeout <= 120) {
      db.systemSettings.adminSessionTimeoutMinutes = Math.round(adminTimeout);
    }
    if (Number.isFinite(rateLimitMax) && rateLimitMax >= 5 && rateLimitMax <= 200) {
      db.systemSettings.rateLimitMaxPerWindow = Math.round(rateLimitMax);
    }
    if (typeof req.body?.enforceHttpsInProd === 'boolean') {
      db.systemSettings.enforceHttpsInProd = req.body.enforceHttpsInProd;
    }
    if (typeof req.body?.enableUsageTelemetry === 'boolean') {
      db.systemSettings.enableUsageTelemetry = req.body.enableUsageTelemetry;
    }

    const rawNewPin =
      typeof req.body?.newMfaPasskey === 'string'
        ? req.body.newMfaPasskey.trim()
        : typeof req.body?.newAdminPin === 'string'
        ? req.body.newAdminPin.trim()
        : '';

    if (rawNewPin) {
      if (!/^\d{6}$/.test(rawNewPin)) {
        res.status(400).json({ error: 'Authentication PIN must be exactly 6 digits.' });
        return;
      }
      if (db.adminAccount) {
        const { hash, salt } = hashSecret(rawNewPin);
        db.adminAccount.passkeyHash = hash;
        db.adminAccount.passkeySalt = salt;
        db.adminAccount.mfaEnabled = true;
      }
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      adminId: req.authCtx!.adminId,
      actorEmail: req.authCtx!.actorEmail,
      actorName: req.authCtx!.actorName,
      action: 'settings_updated',
      changesMade: `${rawNewPin ? 'Rotated 6-digit Authentication PIN & updated ' : 'Updated '}session/security settings (user idle ${db.systemSettings.userSessionTimeoutMinutes}m, admin idle ${db.systemSettings.adminSessionTimeoutMinutes}m, rate limit ${db.systemSettings.rateLimitMaxPerWindow}/15m)`,
      outcome: 'success',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true, systemSettings: db.systemSettings });
  });

  // Structured JSON 404 & error handlers for unmatched /api/* requests
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] unhandled error:', err);
    res.status(500).json({ error: 'Service temporarily unavailable. Please try again.' });
  });

  return app;
}
