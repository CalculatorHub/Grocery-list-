import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  checkRateLimit,
  compareSemver,
  encryptVaultSecret,
  generateOpaqueToken,
  getAdminEmail,
  getConfiguredAdminAccessKey,
  hashSecret,
  hashToken,
  isSessionSecretFromEnv,
  isValidSemver,
  isValidSha256,
  maskIpAddress,
  maskSecretValue,
  normalizeEmail,
  normalizePhone,
  sanitizeText,
  validateAdminKeyStrength,
  validateHttpsUrl,
  verifyFirebaseGoogleIdToken,
  verifySecret,
} from './server/security.ts';
import {
  appendAdminAudit,
  appendLoginActivity,
  appendSecurityEvent,
  CLIENT_APP_VERSION,
  type DatabaseState,
  loadDb,
  type NotificationPrefs,
  pruneExpiredState,
  saveDb,
  type ServerSession,
  type ServerUser,
  type StoredGroceryItem,
} from './server/store.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'mg_sid';
const ABSOLUTE_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days max

interface AuthenticatedContext {
  user: ServerUser;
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

function extractRawToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function isHttpsRequest(req: Request): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(ABSOLUTE_SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function serializeNormalUser(user: ServerUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    authMethod: user.authMethod,
    notificationPrefs: user.notificationPrefs,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function createSessionForUser(
  db: DatabaseState,
  user: ServerUser,
  role: 'user' | 'admin',
  req: Request,
  res: Response
): string {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const ua = sanitizeText(req.headers['user-agent'], 120) || 'Web / Mobile Browser';
  const ipMasked = maskIpAddress(getClientIp(req));

  db.sessions.push({
    tokenHash,
    userId: user.id,
    role,
    sessionVersion: user.sessionVersion,
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + ABSOLUTE_SESSION_TTL_MS,
    deviceLabel: ua,
    ipMasked,
  });

  const userSessions = db.sessions.filter((s) => s.userId === user.id);
  if (userSessions.length > 10) {
    const oldestTokenHash = userSessions[0].tokenHash;
    db.sessions = db.sessions.filter((s) => s.tokenHash !== oldestTokenHash);
  }

  setSessionCookie(req, res, rawToken);
  return rawToken;
}

function authenticateRequest(req: AuthedRequest, res: Response, next: NextFunction): void {
  const rawToken = extractRawToken(req);
  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = loadDb();
  pruneExpiredState(db);
  const tokenHash = hashToken(rawToken);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.sessionVersion !== session.sessionVersion || user.status === 'blocked') {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDb(db);
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Session invalidated or account suspended.' });
    return;
  }

  const now = Date.now();
  const idleMinutes =
    session.role === 'admin'
      ? db.systemSettings.adminSessionTimeoutMinutes
      : db.systemSettings.userSessionTimeoutMinutes;
  const idleLimitMs = Math.max(1, idleMinutes) * 60 * 1000;
  if (now - session.lastActivityAt > idleLimitMs) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDb(db);
    clearSessionCookie(req, res);
    res.status(401).json({
      code: 'INACTIVITY_EXPIRED',
      error: 'Session expired due to inactivity.',
    });
    return;
  }

  session.lastActivityAt = now;
  saveDb(db);

  req.authCtx = { user, session, rawToken };
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  authenticateRequest(req, res, () => {
    const ctx = req.authCtx;
    if (!ctx || ctx.user.role !== 'admin' || ctx.session.role !== 'admin') {
      const db = loadDb();
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'admin',
        message: `Unauthorized admin API access attempt on ${req.path}`,
        actor: ctx?.user.email || ctx?.user.name || 'anonymous',
        ipMasked: maskIpAddress(getClientIp(req)),
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(403).json({ error: 'Administrator authorization required.' });
      return;
    }
    next();
  });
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Baseline Security Headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isHttpsRequest(req)) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  // CSRF check on mutating API calls
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      let sameOrigin = false;
      if (typeof origin === 'string' && typeof host === 'string') {
        try {
          sameOrigin = new URL(origin).host === host;
        } catch {
          sameOrigin = false;
        }
      }
      if (requestedWith !== 'ManaGrocery' && !sameOrigin) {
        const db = loadDb();
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'warning',
          category: 'csrf',
          message: `Blocked cross-origin ${req.method} request to ${req.path}`,
          actor: sanitizeText(origin, 120) || 'unknown-origin',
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
  // 1. SIMPLE PASSWORDLESS USER LOGIN (NO OTP, NO PASSWORD)
  // =========================================================
  app.post('/api/auth/quick-login', (req, res) => {
    const ip = getClientIp(req);
    const db = loadDb();
    pruneExpiredState(db);
    const maxReq = db.systemSettings.rateLimitMaxPerWindow || 25;

    if (!checkRateLimit(`quick-login:${ip}`, maxReq, 15 * 60 * 1000)) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'rate_limit',
        message: 'Rate limit triggered on user quick-login endpoint.',
        actor: 'client',
        ipMasked: maskIpAddress(ip),
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(429).json({ error: 'Too many login requests. Please wait a few minutes.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 80);
    const identifierRaw = sanitizeText(req.body?.identifier, 160);
    const email = normalizeEmail(identifierRaw);
    const phone = normalizePhone(identifierRaw);
    const ua = sanitizeText(req.headers['user-agent'], 120) || 'Web / Mobile Browser';
    const ipMasked = maskIpAddress(ip);
    const nowIso = new Date().toISOString();

    if (!email && !phone) {
      res.status(400).json({ error: 'Please enter a valid email address or mobile number.' });
      return;
    }

    // Never allow unverified Quick Sign-In to claim the admin email
    if (email && email === getAdminEmail()) {
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        identifier: email,
        userName: name || 'Unknown',
        method: 'quick',
        outcome: 'failed',
        reason: 'Attempted admin email via normal quick login',
        deviceLabel: ua,
        ipMasked,
        timestamp: nowIso,
      });
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'auth',
        message: 'Blocked quick-login attempt using protected administrator email.',
        actor: email,
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);
      res.status(403).json({
        error: 'This email is reserved. Please use a personal email or mobile number.',
      });
      return;
    }

    let user = db.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );

    if (user) {
      if (user.status === 'blocked') {
        appendLoginActivity(db, {
          id: crypto.randomUUID(),
          userId: user.id,
          identifier: email || phone,
          userName: user.name,
          method: 'quick',
          outcome: 'blocked',
          reason: user.blockedReason || 'Account suspended by administrator',
          deviceLabel: ua,
          ipMasked,
          timestamp: nowIso,
        });
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'warning',
          category: 'account',
          message: `Suspended account login attempt (${user.email || user.phone})`,
          actor: user.email || user.phone,
          ipMasked,
          timestamp: nowIso,
        });
        saveDb(db);
        res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
        return;
      }

      if (name.length >= 2) {
        user.name = name;
      }
      user.lastLoginAt = nowIso;
      user.lastDeviceLabel = ua;
      user.loginCount = (user.loginCount || 0) + 1;
    } else {
      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
        return;
      }
      user = {
        id: crypto.randomUUID(),
        name,
        email,
        phone,
        authMethod: 'quick',
        role: 'user',
        status: 'active',
        inactivityTimeoutMinutes: db.systemSettings.userSessionTimeoutMinutes || 60,
        sessionVersion: 1,
        notificationPrefs: {
          updates: true,
          announcements: true,
          pushEnabled: false,
        },
        createdAt: nowIso,
        lastLoginAt: nowIso,
        lastDeviceLabel: ua,
        loginCount: 1,
      };
      db.users.push(user);
    }

    const rawToken = createSessionForUser(db, user, 'user', req, res);
    appendLoginActivity(db, {
      id: crypto.randomUUID(),
      userId: user.id,
      identifier: user.email || user.phone,
      userName: user.name,
      method: 'quick',
      outcome: 'success',
      deviceLabel: ua,
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      token: rawToken,
      user: serializeNormalUser(user),
    });
  });

  app.post('/api/auth/google-login', async (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const ua = sanitizeText(req.headers['user-agent'], 120) || 'Web / Mobile Browser';
    const idToken = sanitizeText(req.body?.idToken, 4096);
    if (!idToken) {
      res.status(400).json({ error: 'Google sign-in token is required.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    if (!checkRateLimit(`google-login:${ip}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait.' });
      return;
    }

    try {
      const verified = await verifyFirebaseGoogleIdToken(idToken);
      const nowIso = new Date().toISOString();

      let user = db.users.find(
        (u) => u.firebaseUid === verified.uid || (u.email && u.email === verified.email)
      );

      if (user && user.status === 'blocked') {
        appendLoginActivity(db, {
          id: crypto.randomUUID(),
          userId: user.id,
          identifier: verified.email,
          userName: user.name,
          method: 'google',
          outcome: 'blocked',
          reason: user.blockedReason || 'Account suspended by administrator',
          deviceLabel: ua,
          ipMasked,
          timestamp: nowIso,
        });
        saveDb(db);
        res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
        return;
      }

      if (!user) {
        user = {
          id: crypto.randomUUID(),
          name: verified.name,
          email: verified.email,
          phone: '',
          authMethod: 'google',
          firebaseUid: verified.uid,
          role: 'user',
          status: 'active',
          inactivityTimeoutMinutes: db.systemSettings.userSessionTimeoutMinutes || 60,
          sessionVersion: 1,
          notificationPrefs: {
            updates: true,
            announcements: true,
            pushEnabled: false,
          },
          createdAt: nowIso,
          lastLoginAt: nowIso,
          lastDeviceLabel: ua,
          loginCount: 1,
        };
        db.users.push(user);
      } else {
        user.firebaseUid = verified.uid;
        user.authMethod = 'google';
        user.name = verified.name || user.name;
        user.lastLoginAt = nowIso;
        user.lastDeviceLabel = ua;
        user.loginCount = (user.loginCount || 0) + 1;
      }

      // Normal user portal session always carries 'user' scope only
      const rawToken = createSessionForUser(db, user, 'user', req, res);
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userId: user.id,
        identifier: user.email,
        userName: user.name,
        method: 'google',
        outcome: 'success',
        deviceLabel: ua,
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);

      res.json({
        token: rawToken,
        user: serializeNormalUser(user),
      });
    } catch (error) {
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        identifier: 'google-sso',
        userName: 'Unknown',
        method: 'google',
        outcome: 'failed',
        reason: error instanceof Error ? error.message : 'Token verification failed',
        deviceLabel: ua,
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(401).json({ error: 'Unable to verify Google sign-in.' });
    }
  });

  // =========================================================
  // 2. USER SESSION, NOTIFICATION PREFS, LOGOUT & DELETION
  // =========================================================
  app.get('/api/auth/session', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authCtx!.user;
    res.json({
      user: serializeNormalUser(user),
    });
  });

  app.post('/api/auth/heartbeat', authenticateRequest, (_req: AuthedRequest, res) => {
    res.json({ ok: true });
  });

  app.patch('/api/auth/settings', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (!user) {
      res.status(401).json({ error: 'User not found.' });
      return;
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

  app.post('/api/auth/logout', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tokenHash = req.authCtx!.session.tokenHash;
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDb(db);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (user) {
      user.sessionVersion += 1;
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
      saveDb(db);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/delete-account', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    db.users = db.users.filter((u) => u.id !== user.id);
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    delete db.userLists[user.id];
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'account',
      message: `User deleted their own account (${user.email || user.phone})`,
      actor: user.email || user.phone || user.name,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);

    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================
  // 3. PROTECTED USER GROCERY LIST SYNC (ISOLATED PER USER)
  // =========================================================
  app.get('/api/user/lists/:monthKey', authenticateRequest, (req: AuthedRequest, res) => {
    const monthKey = sanitizeText(req.params.monthKey, 10);
    if (!validateMonthKey(monthKey)) {
      res.status(400).json({ error: 'Invalid month format.' });
      return;
    }
    const db = loadDb();
    const record = db.userLists[req.authCtx!.user.id]?.[monthKey] || null;
    res.json({ monthKey, record });
  });

  app.put('/api/user/lists/:monthKey', authenticateRequest, (req: AuthedRequest, res) => {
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
    if (!db.userLists[req.authCtx!.user.id]) {
      db.userLists[req.authCtx!.user.id] = {};
    }
    const record = {
      items: cleanItems,
      monthlyBudget,
      updatedAt: new Date().toISOString(),
    };
    db.userLists[req.authCtx!.user.id][monthKey] = record;
    saveDb(db);
    res.json({ monthKey, record });
  });

  // =========================================================
  // 4. PUBLIC VERSION CHECK & DOWNLOAD TELEMETRY
  // =========================================================
  app.get('/api/version/check', (req, res) => {
    const rawInstalled = sanitizeText(req.query.installedVersion, 24) || CLIENT_APP_VERSION;
    const installedVersion = isValidSemver(rawInstalled) ? rawInstalled : CLIENT_APP_VERSION;

    const db = loadDb();
    const cfg = db.releaseConfig;
    const updateAvailable = compareSemver(cfg.currentVersion, installedVersion) > 0;
    const belowMinimum = compareSemver(installedVersion, cfg.minSupportedVersion) < 0;
    const isMandatory = belowMinimum || (updateAvailable && cfg.isMandatory);

    res.json({
      installedVersion,
      latestVersion: cfg.currentVersion,
      minSupportedVersion: cfg.minSupportedVersion,
      updateAvailable,
      belowMinimum,
      isMandatory,
      mandatoryReason:
        cfg.mandatoryReason ||
        (belowMinimum
          ? `Your installed version (${installedVersion}) is below the minimum secure version (${cfg.minSupportedVersion}).`
          : 'Critical security and data protection update required.'),
      releaseNotesEn: cfg.releaseNotesEn,
      releaseNotesTe: cfg.releaseNotesTe,
      announcementTitle: cfg.announcementTitle,
      announcementBody: cfg.announcementBody,
      apkDownloadUrl: cfg.apkDownloadUrl,
      apkSha256: cfg.apkSha256,
      publishedAt: cfg.publishedAt,
      notificationsFeed: db.notificationsFeed.slice(0, 10),
    });
  });

  app.post('/api/version/report', (req, res) => {
    const db = loadDb();
    if (!db.systemSettings.enableUsageTelemetry) {
      res.json({ ok: true });
      return;
    }

    const rawDeviceId = sanitizeText(req.body?.deviceId, 128);
    const version = sanitizeText(req.body?.version, 24);
    const platform = sanitizeText(req.body?.platform, 32) || 'web';

    if (!rawDeviceId || !isValidSemver(version)) {
      res.status(400).json({ error: 'Invalid version telemetry payload.' });
      return;
    }

    const deviceKey = hashToken(rawDeviceId).slice(0, 24);
    db.versionReports[deviceKey] = {
      version,
      platform,
      lastSeenAt: new Date().toISOString(),
    };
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

    const dedupeKey = `${hashToken(rawDeviceId).slice(0, 20)}:${channel}`;
    if (!db.downloadStats.byDevice[dedupeKey]) {
      db.downloadStats.totalDownloads += 1;
      if (channel === 'apk') {
        db.downloadStats.apkDownloads += 1;
      } else {
        db.downloadStats.pwaInstalls += 1;
      }
      db.downloadStats.byDevice[dedupeKey] = {
        channel,
        version,
        timestamp: new Date().toISOString(),
      };
      saveDb(db);
    }

    res.json({ ok: true });
  });

  // =========================================================
  // 5. SEPARATE ADMIN AUTHENTICATION (STRICT RBAC)
  // =========================================================
  app.get('/api/admin/auth/status', (req: AuthedRequest, res) => {
    const db = loadDb();
    pruneExpiredState(db);
    const envKey = getConfiguredAdminAccessKey();
    const rawToken = extractRawToken(req);

    let authenticated = false;
    let adminProfile: { name: string; email: string } | null = null;

    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      const session = db.sessions.find((s) => s.tokenHash === tokenHash);
      if (session && session.role === 'admin') {
        const user = db.users.find((u) => u.id === session.userId);
        if (
          user &&
          user.role === 'admin' &&
          user.status === 'active' &&
          user.sessionVersion === session.sessionVersion
        ) {
          const idleLimitMs = Math.max(1, db.systemSettings.adminSessionTimeoutMinutes) * 60 * 1000;
          if (Date.now() - session.lastActivityAt <= idleLimitMs) {
            authenticated = true;
            adminProfile = { name: user.name, email: user.email };
          }
        }
      }
    }

    res.json({
      authenticated,
      adminProfile,
      hasEnvAccessKey: Boolean(envKey),
      needsFirstRunSetup: !envKey && !db.adminBootstrapHash,
      authorizedEmailHint: maskEmailPreview(getAdminEmail()),
    });
  });

  app.post('/api/admin/auth/google', async (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const ua = sanitizeText(req.headers['user-agent'], 120) || 'Admin Browser';
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-google:${ip}`, 10, 15 * 60 * 1000)) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'rate_limit',
        message: 'Admin Google sign-in rate limit exceeded.',
        actor: 'admin-gate',
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(429).json({ error: 'Too many admin sign-in attempts. Wait 15 minutes.' });
      return;
    }

    const idToken = sanitizeText(req.body?.idToken, 4096);
    if (!idToken) {
      res.status(400).json({ error: 'Google ID token required.' });
      return;
    }

    try {
      const verified = await verifyFirebaseGoogleIdToken(idToken);
      const nowIso = new Date().toISOString();

      if (verified.email !== getAdminEmail()) {
        appendLoginActivity(db, {
          id: crypto.randomUUID(),
          identifier: verified.email,
          userName: verified.name,
          method: 'google',
          outcome: 'failed',
          reason: 'Unauthorized email attempted Admin Console sign-in',
          deviceLabel: ua,
          ipMasked,
          timestamp: nowIso,
        });
        appendSecurityEvent(db, {
          id: crypto.randomUUID(),
          severity: 'critical',
          category: 'admin',
          message: `Unauthorized account (${verified.email}) blocked at Admin Google gate.`,
          actor: verified.email,
          ipMasked,
          timestamp: nowIso,
        });
        saveDb(db);
        res.status(403).json({ error: 'This Google account is not authorized as an administrator.' });
        return;
      }

      let adminUser = db.users.find((u) => u.email === verified.email);
      if (!adminUser) {
        adminUser = {
          id: crypto.randomUUID(),
          name: verified.name,
          email: verified.email,
          phone: '',
          authMethod: 'google',
          firebaseUid: verified.uid,
          role: 'admin',
          status: 'active',
          inactivityTimeoutMinutes: db.systemSettings.adminSessionTimeoutMinutes,
          sessionVersion: 1,
          notificationPrefs: { updates: true, announcements: true, pushEnabled: false },
          createdAt: nowIso,
          lastLoginAt: nowIso,
          lastDeviceLabel: ua,
          loginCount: 1,
        };
        db.users.push(adminUser);
      } else {
        adminUser.role = 'admin';
        adminUser.status = 'active';
        adminUser.firebaseUid = verified.uid;
        adminUser.lastLoginAt = nowIso;
        adminUser.lastDeviceLabel = ua;
        adminUser.loginCount = (adminUser.loginCount || 0) + 1;
      }

      const rawToken = createSessionForUser(db, adminUser, 'admin', req, res);
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        userId: adminUser.id,
        identifier: adminUser.email,
        userName: adminUser.name,
        method: 'google',
        outcome: 'success',
        deviceLabel: ua,
        ipMasked,
        timestamp: nowIso,
      });
      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        actorEmail: adminUser.email,
        actorName: adminUser.name,
        action: 'admin_login',
        target: 'Admin Console',
        details: 'Verified administrator Google SSO login',
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);

      res.json({
        token: rawToken,
        adminProfile: { name: adminUser.name, email: adminUser.email },
      });
    } catch (error) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'warning',
        category: 'admin',
        message: 'Failed Google token verification on Admin gate.',
        actor: 'admin-gate',
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(401).json({ error: error instanceof Error ? error.message : 'Admin verification failed.' });
    }
  });

  app.post('/api/admin/auth/claim-key', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const ua = sanitizeText(req.headers['user-agent'], 120) || 'Admin Browser';
    const envKey = getConfiguredAdminAccessKey();
    if (envKey) {
      res.status(400).json({ error: 'Admin access key is configured via server environment.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    if (db.adminBootstrapHash) {
      res.status(409).json({ error: 'Admin access key has already been set up.' });
      return;
    }

    const accessKey = req.body?.accessKey;
    const strength = validateAdminKeyStrength(accessKey);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const nowIso = new Date().toISOString();
    const { hash, salt } = hashSecret(accessKey as string);
    db.adminBootstrapHash = hash;
    db.adminBootstrapSalt = salt;

    const adminEmail = getAdminEmail();
    let adminUser = db.users.find((u) => u.email === adminEmail);
    if (!adminUser) {
      adminUser = {
        id: crypto.randomUUID(),
        name: 'Primary Administrator',
        email: adminEmail,
        phone: '',
        authMethod: 'admin-key',
        role: 'admin',
        status: 'active',
        inactivityTimeoutMinutes: db.systemSettings.adminSessionTimeoutMinutes,
        sessionVersion: 1,
        notificationPrefs: { updates: true, announcements: true, pushEnabled: false },
        createdAt: nowIso,
        lastLoginAt: nowIso,
        lastDeviceLabel: ua,
        loginCount: 1,
      };
      db.users.push(adminUser);
    } else {
      adminUser.role = 'admin';
      adminUser.status = 'active';
      adminUser.lastLoginAt = nowIso;
      adminUser.lastDeviceLabel = ua;
      adminUser.loginCount = (adminUser.loginCount || 0) + 1;
    }

    const rawToken = createSessionForUser(db, adminUser, 'admin', req, res);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: adminUser.email,
      actorName: adminUser.name,
      action: 'admin_key_claimed',
      target: 'Admin Console',
      details: 'First-run admin access key configured and session opened',
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      token: rawToken,
      adminProfile: { name: adminUser.name, email: adminUser.email },
    });
  });

  app.post('/api/admin/auth/key', (req, res) => {
    const ip = getClientIp(req);
    const ipMasked = maskIpAddress(ip);
    const ua = sanitizeText(req.headers['user-agent'], 120) || 'Admin Browser';
    const db = loadDb();
    pruneExpiredState(db);

    if (!checkRateLimit(`admin-key:${ip}`, 10, 15 * 60 * 1000)) {
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'rate_limit',
        message: 'Brute-force rate limit triggered on Admin access key gate.',
        actor: 'admin-gate',
        ipMasked,
        timestamp: new Date().toISOString(),
      });
      saveDb(db);
      res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
      return;
    }

    const accessKey = typeof req.body?.accessKey === 'string' ? req.body.accessKey : '';
    if (!accessKey) {
      res.status(400).json({ error: 'Admin access key is required.' });
      return;
    }

    const envKey = getConfiguredAdminAccessKey();
    let valid = false;
    if (envKey) {
      const a = Buffer.from(accessKey);
      const b = Buffer.from(envKey);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.adminBootstrapHash && db.adminBootstrapSalt) {
      valid = verifySecret(accessKey, db.adminBootstrapHash, db.adminBootstrapSalt);
    }

    const nowIso = new Date().toISOString();
    if (!valid) {
      appendLoginActivity(db, {
        id: crypto.randomUUID(),
        identifier: getAdminEmail(),
        userName: 'Admin Gate',
        method: 'admin-key',
        outcome: 'failed',
        reason: 'Invalid administrator access key',
        deviceLabel: ua,
        ipMasked,
        timestamp: nowIso,
      });
      appendSecurityEvent(db, {
        id: crypto.randomUUID(),
        severity: 'critical',
        category: 'admin',
        message: 'Failed administrator access key authentication attempt.',
        actor: 'admin-gate',
        ipMasked,
        timestamp: nowIso,
      });
      saveDb(db);
      res.status(403).json({ error: 'Invalid administrator access key.' });
      return;
    }

    const adminEmail = getAdminEmail();
    let adminUser = db.users.find((u) => u.email === adminEmail);
    if (!adminUser) {
      adminUser = {
        id: crypto.randomUUID(),
        name: 'Primary Administrator',
        email: adminEmail,
        phone: '',
        authMethod: 'admin-key',
        role: 'admin',
        status: 'active',
        inactivityTimeoutMinutes: db.systemSettings.adminSessionTimeoutMinutes,
        sessionVersion: 1,
        notificationPrefs: { updates: true, announcements: true, pushEnabled: false },
        createdAt: nowIso,
        lastLoginAt: nowIso,
        lastDeviceLabel: ua,
        loginCount: 1,
      };
      db.users.push(adminUser);
    } else {
      adminUser.role = 'admin';
      adminUser.status = 'active';
      adminUser.lastLoginAt = nowIso;
      adminUser.lastDeviceLabel = ua;
      adminUser.loginCount = (adminUser.loginCount || 0) + 1;
    }

    const rawToken = createSessionForUser(db, adminUser, 'admin', req, res);
    appendLoginActivity(db, {
      id: crypto.randomUUID(),
      userId: adminUser.id,
      identifier: adminUser.email,
      userName: adminUser.name,
      method: 'admin-key',
      outcome: 'success',
      deviceLabel: ua,
      ipMasked,
      timestamp: nowIso,
    });
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: adminUser.email,
      actorName: adminUser.name,
      action: 'admin_login',
      target: 'Admin Console',
      details: 'Administrator authenticated via server access key',
      ipMasked,
      timestamp: nowIso,
    });
    saveDb(db);

    res.json({
      token: rawToken,
      adminProfile: { name: adminUser.name, email: adminUser.email },
    });
  });

  app.post('/api/admin/auth/logout', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    const tokenHash = req.authCtx!.session.tokenHash;
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'admin_logout',
      target: 'Admin Console',
      details: 'Administrator signed out',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================
  // 6. PROTECTED ADMIN DASHBOARD APIS
  // =========================================================
  app.get('/api/admin/dashboard', requireAdmin, (req: AuthedRequest, res) => {
    const db = loadDb();
    pruneExpiredState(db);
    const now = Date.now();
    const activeCutoffMs = 24 * 60 * 60 * 1000;

    // Active vs inactive users based on active sessions OR login in last 24h
    const activeSessionUserIds = new Set(db.sessions.map((s) => s.userId));
    let activeUsersCount = 0;
    let inactiveUsersCount = 0;
    let blockedUsersCount = 0;

    const usersList = db.users.map((u) => {
      const lastLoginMs = Date.parse(u.lastLoginAt) || 0;
      const isOnlineOrRecent =
        u.status === 'active' &&
        (activeSessionUserIds.has(u.id) || now - lastLoginMs <= activeCutoffMs);
      if (u.status === 'blocked') {
        blockedUsersCount += 1;
      } else if (isOnlineOrRecent) {
        activeUsersCount += 1;
      } else {
        inactiveUsersCount += 1;
      }

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        authMethod: u.authMethod,
        role: u.role,
        status: u.status,
        blockedReason: u.blockedReason || '',
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        lastDeviceLabel: u.lastDeviceLabel,
        loginCount: u.loginCount,
        activeSessionsCount: db.sessions.filter((s) => s.userId === u.id).length,
        isCurrentlyActive: isOnlineOrRecent,
      };
    });

    const versionDistribution: Record<string, number> = {};
    const platformCounts: Record<string, number> = {};
    const trackedDevices = Object.entries(db.versionReports).map(([id, rep]) => {
      versionDistribution[rep.version] = (versionDistribution[rep.version] || 0) + 1;
      platformCounts[rep.platform] = (platformCounts[rep.platform] || 0) + 1;
      return {
        deviceHash: id,
        version: rep.version,
        platform: rep.platform,
        lastSeenAt: rep.lastSeenAt,
        active: now - (Date.parse(rep.lastSeenAt) || 0) <= activeCutoffMs,
      };
    });

    const activeSessions = db.sessions.map((s) => {
      const u = db.users.find((usr) => usr.id === s.userId);
      return {
        sessionPrefix: s.tokenHash.slice(0, 12),
        userId: s.userId,
        userName: u?.name || 'Unknown',
        userContact: u?.email || u?.phone || 'N/A',
        role: s.role,
        deviceLabel: s.deviceLabel,
        ipMasked: s.ipMasked,
        createdAt: new Date(s.createdAt).toISOString(),
        lastActivityAt: new Date(s.lastActivityAt).toISOString(),
        expiresAt: new Date(s.expiresAt).toISOString(),
      };
    });

    // Real, un-faked security status diagnostics
    const httpsActive = isHttpsRequest(req) || process.env.NODE_ENV !== 'production';
    const sessionSecretEnv = isSessionSecretFromEnv();
    const envAdminKeyConfigured = Boolean(getConfiguredAdminAccessKey());
    const adminAuthConfigured = envAdminKeyConfigured || Boolean(db.adminBootstrapHash);
    const firebaseStatus = readFirebaseConfigStatus();
    const vapidConfigured = Boolean(process.env.VITE_FIREBASE_VAPID_KEY?.trim());
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const criticalEventsCount = db.securityEvents.filter(
      (ev) => ev.severity === 'critical'
    ).length;

    const securityChecks = [
      {
        id: 'app-security',
        label: 'Application Security Status',
        status: httpsActive ? 'secure' : 'critical',
        statusText: httpsActive ? 'Secure' : 'Critical — HTTPS Missing',
        detail: httpsActive
          ? 'Security headers (nosniff, Referrer-Policy, Permissions-Policy) and XSS-safe bindings active.'
          : 'Production traffic is not served over HTTPS.',
      },
      {
        id: 'api-security',
        label: 'API Security Status',
        status: 'secure',
        statusText: 'Secure',
        detail: `CSRF origin checks, 512kb payload limit, no-store cache headers, and rate limiting (${db.systemSettings.rateLimitMaxPerWindow}/15m) enforced.`,
      },
      {
        id: 'auth-status',
        label: 'Authentication Status',
        status: adminAuthConfigured ? 'secure' : 'warning',
        statusText: adminAuthConfigured ? 'Active & Enforced' : 'Warning — Setup Incomplete',
        detail: firebaseStatus.configured
          ? 'Passwordless user sessions + RBAC admin gate with cryptographic Google RS256 verification and scrypt key hashing.'
          : 'RBAC admin gate active; Firebase project config not detected.',
      },
      {
        id: 'server-security',
        label: 'Server Security Status',
        status: sessionSecretEnv ? 'secure' : 'warning',
        statusText: sessionSecretEnv ? 'Secure' : 'Warning — Ephemeral Session Key',
        detail: sessionSecretEnv
          ? 'SESSION_SECRET loaded from server environment variables.'
          : 'Using runtime cryptographic fallback SESSION_SECRET. Set SESSION_SECRET in server environment for persistent sessions across restarts.',
      },
      {
        id: 'database-security',
        label: 'Database Security Status',
        status: firebaseStatus.configured ? 'secure' : 'not_configured',
        statusText: firebaseStatus.configured
          ? 'Active (Local Atomic Store + Firestore Rules)'
          : 'Local Store Only (Cloud DB Not Configured)',
        detail: firebaseStatus.configured
          ? `Server store isolated in atomic .data storage; Firestore rules enforced for project ${firebaseStatus.projectId}.`
          : 'Atomic server file store active; external Firestore database is not configured.',
      },
      {
        id: 'push-config',
        label: 'External Web Push VAPID Relay',
        status: vapidConfigured ? 'secure' : 'not_configured',
        statusText: vapidConfigured ? 'Configured' : 'Not Configured',
        detail: vapidConfigured
          ? 'VITE_FIREBASE_VAPID_KEY configured for background Web Push.'
          : 'In-app and browser permission notifications active; external VAPID push key is Not Configured.',
      },
    ];

    // Masked secrets inventory (NEVER returning actual key values!)
    const envSecrets = [
      {
        id: 'env-session-secret',
        name: 'SESSION_SECRET',
        description: 'HMAC-SHA256 signing & AES-256-GCM vault derivation key',
        scope: 'env',
        configured: sessionSecretEnv,
        maskedPreview: sessionSecretEnv
          ? maskSecretValue(process.env.SESSION_SECRET)
          : 'Not Configured (Runtime Fallback)',
        lastRotatedAt: '',
        lastAccessedAt: new Date().toISOString(),
        rotationCount: 0,
      },
      {
        id: 'env-admin-access-key',
        name: 'ADMIN_ACCESS_KEY',
        description: 'Environment administrator console unlock credential',
        scope: 'env',
        configured: envAdminKeyConfigured,
        maskedPreview: envAdminKeyConfigured
          ? maskSecretValue(getConfiguredAdminAccessKey())
          : db.adminBootstrapHash
          ? '•••••••• (Claimed Hash)'
          : 'Not Configured',
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-admin-email',
        name: 'ADMIN_EMAIL',
        description: 'Authorized Google identity permitted on /admin',
        scope: 'env',
        configured: Boolean(process.env.ADMIN_EMAIL?.trim()),
        maskedPreview: maskEmailPreview(getAdminEmail()),
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
      {
        id: 'env-gemini-key',
        name: 'GEMINI_API_KEY',
        description: 'Server-side AI integration key (never exposed to clients)',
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

    // Update status computation
    const cfg = db.releaseConfig;
    const isBehind = compareSemver(cfg.currentVersion, CLIENT_APP_VERSION) > 0;
    const belowMin = compareSemver(CLIENT_APP_VERSION, cfg.minSupportedVersion) < 0;
    const updateStatus =
      belowMin || (isBehind && cfg.isMandatory)
        ? 'mandatory_enforced'
        : isBehind
        ? 'update_available'
        : 'up_to_date';

    const failedLoginsCount = db.loginActivity.filter((l) => l.outcome !== 'success').length;

    res.json({
      overview: {
        totalUsers: db.users.length,
        activeUsers: activeUsersCount,
        inactiveUsers: inactiveUsersCount,
        blockedUsers: blockedUsersCount,
        totalDownloads: db.downloadStats.totalDownloads,
        pwaInstalls: db.downloadStats.pwaInstalls,
        apkDownloads: db.downloadStats.apkDownloads,
        installedAppVersion: CLIENT_APP_VERSION,
        latestVersion: cfg.currentVersion,
        minSupportedVersion: cfg.minSupportedVersion,
        updateStatus,
        lastUpdateDate: cfg.publishedAt,
        criticalSecurityAlertsCount: criticalEventsCount,
        failedLoginsCount,
        activeSessionsCount: activeSessions.length,
      },
      tracker: {
        versionDistribution,
        platformCounts,
        totalTrackedDevices: trackedDevices.length,
        trackedDevices: trackedDevices.slice(0, 100),
      },
      users: usersList,
      loginActivity: db.loginActivity.slice(0, 100),
      activeSessions,
      securityChecks,
      securityEvents: db.securityEvents.slice(0, 100),
      secrets: [...envSecrets, ...vaultSecrets],
      releaseConfig: cfg,
      notificationsFeed: db.notificationsFeed,
      adminAuditLogs: db.adminAuditLogs.slice(0, 120),
      systemSettings: db.systemSettings,
    });
  });

  app.patch('/api/admin/users/:userId/status', requireAdmin, (req: AuthedRequest, res) => {
    const userId = sanitizeText(req.params.userId, 80);
    const nextStatus = req.body?.status === 'blocked' ? 'blocked' : 'active';
    const reason = sanitizeText(req.body?.reason, 200);
    const db = loadDb();
    const target = db.users.find((u) => u.id === userId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.id === req.authCtx!.user.id && nextStatus === 'blocked') {
      res.status(400).json({ error: 'You cannot block your own active administrator account.' });
      return;
    }

    target.status = nextStatus;
    target.blockedReason = nextStatus === 'blocked' ? reason || 'Suspended by administrator' : '';
    if (nextStatus === 'blocked') {
      target.sessionVersion += 1;
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
    }

    const nowIso = new Date().toISOString();
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: nextStatus === 'blocked' ? 'user_blocked' : 'user_unblocked',
      target: target.email || target.phone || target.name,
      details:
        nextStatus === 'blocked'
          ? `Account blocked (${target.blockedReason})`
          : 'Account restored to active status',
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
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
      const target = db.users.find((u) => u.id === userId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      target.sessionVersion += 1;
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => s.userId !== target.id);
      const revokedCount = before - db.sessions.length;

      appendAdminAudit(db, {
        id: crypto.randomUUID(),
        actorEmail: req.authCtx!.user.email,
        actorName: req.authCtx!.user.name,
        action: 'sessions_revoked',
        target: target.email || target.phone || target.name,
        details: `Terminated ${revokedCount} active session(s)`,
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
      res.status(400).json({ error: 'Use Logout to end your current admin session.' });
      return;
    }
    db.sessions = db.sessions.filter((s) => s.tokenHash !== targetSession.tokenHash);
    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'session_terminated',
      target: prefix,
      details: `Terminated session on ${targetSession.deviceLabel}`,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true });
  });

  app.put('/api/admin/releases', requireAdmin, (req: AuthedRequest, res) => {
    const currentVersion = sanitizeText(req.body?.currentVersion, 24);
    const minSupportedVersion = sanitizeText(req.body?.minSupportedVersion, 24);
    const isMandatory = Boolean(req.body?.isMandatory);
    const mandatoryReason = sanitizeText(req.body?.mandatoryReason, 300);
    const releaseNotesEn = sanitizeText(req.body?.releaseNotesEn, 1000);
    const releaseNotesTe = sanitizeText(req.body?.releaseNotesTe, 1000);
    const announcementTitle = sanitizeText(req.body?.announcementTitle, 140);
    const announcementBody = sanitizeText(req.body?.announcementBody, 500);
    const apkRaw = sanitizeText(req.body?.apkDownloadUrl, 500);
    const apkDownloadUrl = apkRaw ? validateHttpsUrl(apkRaw) : '';
    const apkSha256 = sanitizeText(req.body?.apkSha256, 80);

    if (!isValidSemver(currentVersion) || !isValidSemver(minSupportedVersion)) {
      res.status(400).json({ error: 'Versions must use SemVer format (e.g., 2.2.0).' });
      return;
    }
    if (compareSemver(minSupportedVersion, currentVersion) > 0) {
      res.status(400).json({
        error: 'Minimum supported version cannot be higher than the latest version.',
      });
      return;
    }
    if (apkRaw && !apkDownloadUrl) {
      res.status(400).json({ error: 'APK download link must be a valid public HTTPS URL.' });
      return;
    }
    if (!isValidSha256(apkSha256)) {
      res.status(400).json({ error: 'APK SHA-256 checksum must be 64 hexadecimal characters.' });
      return;
    }

    const db = loadDb();
    const nowIso = new Date().toISOString();
    db.releaseConfig = {
      currentVersion,
      minSupportedVersion,
      isMandatory,
      mandatoryReason,
      releaseNotesEn,
      releaseNotesTe,
      announcementTitle,
      announcementBody,
      apkDownloadUrl,
      apkSha256: apkSha256.toLowerCase(),
      publishedAt: nowIso,
      publishedBy: req.authCtx!.user.email || req.authCtx!.user.name,
    };

    const publishNotification = Boolean(req.body?.publishNotification);
    if (publishNotification) {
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
      db.notificationsFeed = db.notificationsFeed.slice(0, 40);
    }

    if (announcementTitle && announcementBody) {
      db.notificationsFeed.unshift({
        id: crypto.randomUUID(),
        type: 'announcement',
        version: currentVersion,
        title: announcementTitle,
        body: announcementBody,
        createdAt: nowIso,
      });
      db.notificationsFeed = db.notificationsFeed.slice(0, 40);
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'publish_release',
      target: `v${currentVersion}`,
      details: `${isMandatory ? 'Mandatory' : 'Optional'} release published (min v${minSupportedVersion})`,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    saveDb(db);
    res.json({ ok: true, releaseConfig: db.releaseConfig });
  });

  app.post('/api/admin/notifications', requireAdmin, (req: AuthedRequest, res) => {
    const title = sanitizeText(req.body?.title, 140);
    const body = sanitizeText(req.body?.body, 500);
    const type: 'optional_update' | 'mandatory_update' | 'announcement' =
      req.body?.type === 'mandatory_update'
        ? 'mandatory_update'
        : req.body?.type === 'optional_update'
        ? 'optional_update'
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
    db.notificationsFeed = db.notificationsFeed.slice(0, 40);

    if (type === 'announcement') {
      db.releaseConfig.announcementTitle = title;
      db.releaseConfig.announcementBody = body;
      db.releaseConfig.publishedAt = nowIso;
    }

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'publish_notification',
      target: title,
      details: `Broadcasted ${type} notification`,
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
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'delete_notification',
      target: id,
      details: 'Removed notification from broadcast feed',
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
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'secret_rotated',
      target: secret.name,
      details: `Rotated backend vault secret (rotation #${secret.rotationCount}; value masked)`,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    appendSecurityEvent(db, {
      id: crypto.randomUUID(),
      severity: 'info',
      category: 'secrets',
      message: `Vault secret ${secret.name} rotated by administrator`,
      actor: req.authCtx!.user.email,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: nowIso,
    });
    saveDb(db);

    // NEVER return the unmasked secret value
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

    appendAdminAudit(db, {
      id: crypto.randomUUID(),
      actorEmail: req.authCtx!.user.email,
      actorName: req.authCtx!.user.name,
      action: 'settings_updated',
      target: 'System Settings',
      details: `Updated timeouts & security policies (admin idle ${db.systemSettings.adminSessionTimeoutMinutes}m, rate limit ${db.systemSettings.rateLimitMaxPerWindow}/15m)`,
      ipMasked: maskIpAddress(getClientIp(req)),
      timestamp: new Date().toISOString(),
    });
    saveDb(db);
    res.json({ ok: true, systemSettings: db.systemSettings });
  });

  const httpServer = http.createServer(app);

  // =========================================================
  // 7. VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // =========================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: !disableHmr,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mana Grocery server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
