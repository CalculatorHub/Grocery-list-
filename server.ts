import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  checkRateLimit,
  compareSemver,
  generateNumericOtp,
  generateOpaqueToken,
  getAdminEmail,
  hashSecret,
  hashToken,
  isValidSemver,
  isValidSha256,
  normalizeEmail,
  normalizePhone,
  sanitizeText,
  validateHttpsUrl,
  validatePasswordStrength,
  verifySecret,
} from './server/security.ts';
import {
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
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_OTP_ATTEMPTS = 5;

interface AuthenticatedContext {
  user: ServerUser;
  session: ServerSession;
  rawToken: string;
}

interface AuthedRequest extends Request {
  authCtx?: AuthenticatedContext;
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

function serializePublicUser(user: ServerUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    verified: user.verified,
    inactivityTimeoutMinutes: user.inactivityTimeoutMinutes,
    notificationPrefs: user.notificationPrefs,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function createSessionForUser(
  db: DatabaseState,
  user: ServerUser,
  req: Request,
  res: Response
): string {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const ua = sanitizeText(req.headers['user-agent'], 120) || 'Web / Mobile Browser';

  db.sessions.push({
    tokenHash,
    userId: user.id,
    sessionVersion: user.sessionVersion,
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + ABSOLUTE_SESSION_TTL_MS,
    deviceLabel: ua,
  });

  // Cap active sessions per user to last 10 devices
  const userSessions = db.sessions.filter((s) => s.userId === user.id);
  if (userSessions.length > 10) {
    const oldestTokenHash = userSessions[0].tokenHash;
    db.sessions = db.sessions.filter((s) => s.tokenHash !== oldestTokenHash);
  }

  setSessionCookie(req, res, rawToken);
  return rawToken;
}

async function deliverOtpNotification(
  channel: 'email' | 'phone',
  destination: string,
  otp: string,
  purpose: string
): Promise<{ deliveredExternally: boolean; previewOtpHint?: string }> {
  const webhookRaw =
    channel === 'email' ? process.env.SMTP_WEBHOOK_URL : process.env.SMS_WEBHOOK_URL;
  const webhookUrl = validateHttpsUrl(webhookRaw);

  if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app: 'Mana Grocery',
          channel,
          to: destination,
          purpose,
          otp,
          expiresMinutes: 5,
        }),
      });
      if (response.ok) {
        return { deliveredExternally: true };
      }
    } catch (error) {
      console.error('External OTP webhook failed:', error);
    }
  }

  // Preview / non-gateway mode fallback so OTP flow is testable end-to-end
  return {
    deliveredExternally: false,
    previewOtpHint: otp,
  };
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
  if (!user || user.sessionVersion !== session.sessionVersion) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDb(db);
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Session invalidated. Please log in again.' });
    return;
  }

  const now = Date.now();
  const idleLimitMs = Math.max(1, user.inactivityTimeoutMinutes) * 60 * 1000;
  if (now - session.lastActivityAt > idleLimitMs) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
    saveDb(db);
    clearSessionCookie(req, res);
    res.status(401).json({
      code: 'INACTIVITY_EXPIRED',
      error: 'Automatically logged out due to inactivity.',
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
    const user = req.authCtx?.user;
    if (!user || user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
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
        res.status(403).json({ error: 'Cross-site request blocked.' });
        return;
      }
    }
    next();
  });

  // =========================================================
  // 1. REGISTRATION WITH OTP VERIFICATION
  // =========================================================
  app.post('/api/auth/register/request-otp', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reg:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please try again in a few minutes.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 80);
    const email = normalizeEmail(req.body?.email);
    const phone = normalizePhone(req.body?.phone);
    const password = req.body?.password;
    const channel: 'email' | 'phone' = req.body?.channel === 'phone' ? 'phone' : 'email';

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (min 2 characters).' });
      return;
    }
    if (!email && !phone) {
      res.status(400).json({ error: 'Provide a valid email address or mobile number.' });
      return;
    }
    if (channel === 'email' && !email) {
      res.status(400).json({ error: 'Valid email address is required for Email OTP.' });
      return;
    }
    if (channel === 'phone' && !phone) {
      res.status(400).json({ error: 'Valid 10-digit or +country mobile number is required for SMS OTP.' });
      return;
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);

    const duplicate = db.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );
    if (duplicate) {
      res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
      return;
    }

    const otp = generateNumericOtp();
    const { hash: otpHash, salt: otpSalt } = hashSecret(otp);
    const { hash: passwordHash, salt: passwordSalt } = hashSecret(password as string);
    const challengeId = crypto.randomUUID();
    const identifier = channel === 'email' ? email : phone;

    db.otpChallenges.push({
      id: challengeId,
      identifier,
      channel,
      purpose: 'register',
      otpHash,
      otpSalt,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      pendingName: name,
      pendingEmail: email,
      pendingPhone: phone,
      pendingPasswordHash: passwordHash,
      pendingPasswordSalt: passwordSalt,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const delivery = await deliverOtpNotification(channel, identifier, otp, 'register');
    res.json({
      challengeId,
      channel,
      destination: identifier,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      deliveredExternally: delivery.deliveredExternally,
      previewOtpHint: delivery.previewOtpHint,
    });
  });

  app.post('/api/auth/register/verify-otp', (req, res) => {
    const challengeId = sanitizeText(req.body?.challengeId, 80);
    const otp = sanitizeText(req.body?.otp, 10);

    if (!challengeId || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Valid 6-digit OTP is required.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    const challenge = db.otpChallenges.find(
      (c) => c.id === challengeId && c.purpose === 'register'
    );
    if (!challenge) {
      res.status(400).json({ error: 'OTP expired or invalid. Please request a new code.' });
      return;
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
      saveDb(db);
      res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new code.' });
      return;
    }

    challenge.attempts += 1;
    if (!verifySecret(otp, challenge.otpHash, challenge.otpSalt)) {
      saveDb(db);
      res.status(400).json({ error: 'Incorrect OTP code.' });
      return;
    }

    const duplicate = db.users.find(
      (u) =>
        (challenge.pendingEmail && u.email === challenge.pendingEmail) ||
        (challenge.pendingPhone && u.phone === challenge.pendingPhone)
    );
    if (duplicate) {
      res.status(409).json({ error: 'Account already exists.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const isAdminAccount =
      Boolean(challenge.pendingEmail) && challenge.pendingEmail === getAdminEmail();

    const newUser: ServerUser = {
      id: crypto.randomUUID(),
      name: challenge.pendingName || 'Mana Grocery User',
      email: challenge.pendingEmail || '',
      phone: challenge.pendingPhone || '',
      passwordHash: challenge.pendingPasswordHash || '',
      passwordSalt: challenge.pendingPasswordSalt || '',
      role: isAdminAccount ? 'admin' : 'user',
      verified: true,
      inactivityTimeoutMinutes: 15,
      sessionVersion: 1,
      notificationPrefs: {
        updates: true,
        announcements: true,
        pushEnabled: false,
      },
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };

    db.users.push(newUser);
    db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
    const rawToken = createSessionForUser(db, newUser, req, res);
    saveDb(db);

    res.status(201).json({
      token: rawToken,
      user: serializePublicUser(newUser),
    });
  });

  // =========================================================
  // 2. LOGIN WITH PASSWORD + OTP VERIFICATION
  // =========================================================
  app.post('/api/auth/login/request-otp', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }

    const identifierRaw = sanitizeText(req.body?.identifier, 160);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const email = normalizeEmail(identifierRaw);
    const phone = normalizePhone(identifierRaw);

    if ((!email && !phone) || !password) {
      res.status(400).json({ error: 'Enter your email or mobile number and password.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);

    const user = db.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );
    if (!user || !verifySecret(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const channel: 'email' | 'phone' = email ? 'email' : 'phone';
    const destination = email || phone;
    const otp = generateNumericOtp();
    const { hash: otpHash, salt: otpSalt } = hashSecret(otp);
    const challengeId = crypto.randomUUID();

    db.otpChallenges.push({
      id: challengeId,
      identifier: destination,
      channel,
      purpose: 'login',
      otpHash,
      otpSalt,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      userId: user.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const delivery = await deliverOtpNotification(channel, destination, otp, 'login');
    res.json({
      challengeId,
      channel,
      destination,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      deliveredExternally: delivery.deliveredExternally,
      previewOtpHint: delivery.previewOtpHint,
    });
  });

  app.post('/api/auth/login/verify-otp', (req, res) => {
    const challengeId = sanitizeText(req.body?.challengeId, 80);
    const otp = sanitizeText(req.body?.otp, 10);

    if (!challengeId || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Valid 6-digit OTP is required.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    const challenge = db.otpChallenges.find(
      (c) => c.id === challengeId && c.purpose === 'login'
    );
    if (!challenge) {
      res.status(400).json({ error: 'Login OTP expired or invalid.' });
      return;
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
      saveDb(db);
      res.status(429).json({ error: 'Too many failed OTP attempts. Please log in again.' });
      return;
    }

    challenge.attempts += 1;
    if (!verifySecret(otp, challenge.otpHash, challenge.otpSalt)) {
      saveDb(db);
      res.status(400).json({ error: 'Incorrect OTP code.' });
      return;
    }

    const user = db.users.find((u) => u.id === challenge.userId);
    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }

    // Re-sync admin role deterministically from server config
    if (user.email && user.email === getAdminEmail()) {
      user.role = 'admin';
    }
    user.lastLoginAt = new Date().toISOString();
    db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
    const rawToken = createSessionForUser(db, user, req, res);
    saveDb(db);

    res.json({
      token: rawToken,
      user: serializePublicUser(user),
    });
  });

  // =========================================================
  // 3. FORGOT PASSWORD & RESET
  // =========================================================
  app.post('/api/auth/forgot/request-otp', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`forgot:${ip}`, 8, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many reset requests. Please try later.' });
      return;
    }

    const identifierRaw = sanitizeText(req.body?.identifier, 160);
    const email = normalizeEmail(identifierRaw);
    const phone = normalizePhone(identifierRaw);
    if (!email && !phone) {
      res.status(400).json({ error: 'Enter a valid email or mobile number.' });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    const user = db.users.find(
      (u) => (email && u.email === email) || (phone && u.phone === phone)
    );

    if (!user) {
      // Do not leak whether account exists
      res.json({
        challengeId: crypto.randomUUID(),
        channel: email ? 'email' : 'phone',
        destination: email || phone,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        deliveredExternally: true,
      });
      return;
    }

    const channel: 'email' | 'phone' = email ? 'email' : 'phone';
    const destination = email || phone;
    const otp = generateNumericOtp();
    const { hash: otpHash, salt: otpSalt } = hashSecret(otp);
    const challengeId = crypto.randomUUID();

    db.otpChallenges.push({
      id: challengeId,
      identifier: destination,
      channel,
      purpose: 'reset',
      otpHash,
      otpSalt,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      userId: user.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const delivery = await deliverOtpNotification(channel, destination, otp, 'reset');
    res.json({
      challengeId,
      channel,
      destination,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      deliveredExternally: delivery.deliveredExternally,
      previewOtpHint: delivery.previewOtpHint,
    });
  });

  app.post('/api/auth/forgot/reset', (req, res) => {
    const challengeId = sanitizeText(req.body?.challengeId, 80);
    const otp = sanitizeText(req.body?.otp, 10);
    const newPassword = req.body?.newPassword;

    if (!challengeId || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Valid 6-digit OTP is required.' });
      return;
    }

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.reason });
      return;
    }

    const db = loadDb();
    pruneExpiredState(db);
    const challenge = db.otpChallenges.find(
      (c) => c.id === challengeId && c.purpose === 'reset'
    );
    if (!challenge) {
      res.status(400).json({ error: 'Reset OTP expired or invalid.' });
      return;
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
      saveDb(db);
      res.status(429).json({ error: 'Too many failed attempts. Request a new reset code.' });
      return;
    }

    challenge.attempts += 1;
    if (!verifySecret(otp, challenge.otpHash, challenge.otpSalt)) {
      saveDb(db);
      res.status(400).json({ error: 'Incorrect OTP code.' });
      return;
    }

    const user = db.users.find((u) => u.id === challenge.userId);
    if (!user) {
      res.status(400).json({ error: 'Account not found.' });
      return;
    }

    const { hash, salt } = hashSecret(newPassword as string);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.sessionVersion += 1; // Revoke all sessions everywhere on password reset
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
    saveDb(db);

    clearSessionCookie(req, res);
    res.json({ ok: true, message: 'Password reset successful. Please log in.' });
  });

  // =========================================================
  // 4. SESSION, SETTINGS, LOGOUT ALL & ACCOUNT DELETION
  // =========================================================
  app.get('/api/auth/session', authenticateRequest, (req: AuthedRequest, res) => {
    const user = req.authCtx!.user;
    res.json({
      user: serializePublicUser(user),
      activeDevicesCount: loadDb().sessions.filter((s) => s.userId === user.id).length,
    });
  });

  app.post('/api/auth/heartbeat', authenticateRequest, (req: AuthedRequest, res) => {
    res.json({
      ok: true,
      inactivityTimeoutMinutes: req.authCtx!.user.inactivityTimeoutMinutes,
    });
  });

  app.patch('/api/auth/settings', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (!user) {
      res.status(401).json({ error: 'User not found.' });
      return;
    }

    if (req.body?.inactivityTimeoutMinutes !== undefined) {
      const mins = Number(req.body.inactivityTimeoutMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 120) {
        res.status(400).json({ error: 'Inactivity timeout must be between 1 and 120 minutes.' });
        return;
      }
      user.inactivityTimeoutMinutes = Math.round(mins);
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
    res.json({ user: serializePublicUser(user) });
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
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (!verifySecret(password, user.passwordHash, user.passwordSalt)) {
      res.status(403).json({ error: 'Incorrect password confirmation.' });
      return;
    }

    db.users = db.users.filter((u) => u.id !== user.id);
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    db.otpChallenges = db.otpChallenges.filter((c) => c.userId !== user.id);
    delete db.userLists[user.id];
    saveDb(db);

    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================
  // 5. PROTECTED USER GROCERY LIST SYNC (ISOLATED PER USER)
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
  // 6. VERSION CHECK, MANDATORY UPDATES & TELEMETRY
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
    const rawDeviceId = sanitizeText(req.body?.deviceId, 128);
    const version = sanitizeText(req.body?.version, 24);
    const platform = sanitizeText(req.body?.platform, 32) || 'web';

    if (!rawDeviceId || !isValidSemver(version)) {
      res.status(400).json({ error: 'Invalid version telemetry payload.' });
      return;
    }

    const deviceKey = hashToken(rawDeviceId).slice(0, 24);
    const db = loadDb();
    db.versionReports[deviceKey] = {
      version,
      platform,
      lastSeenAt: new Date().toISOString(),
    };
    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================
  // 7. ADMIN VERSION MANAGEMENT DASHBOARD APIS
  // =========================================================
  app.get('/api/admin/status', authenticateRequest, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.authCtx!.user;
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    res.json({
      isAdmin: user.role === 'admin',
      hasEnvPasscode: Boolean(envPasscode),
      needsFirstRunSetup: !envPasscode && !db.adminBootstrapHash,
    });
  });

  app.post('/api/admin/claim-passcode', authenticateRequest, (req: AuthedRequest, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    if (envPasscode) {
      res.status(400).json({ error: 'Admin passcode is managed via server environment.' });
      return;
    }

    const db = loadDb();
    if (db.adminBootstrapHash) {
      res.status(409).json({ error: 'Admin passcode has already been claimed.' });
      return;
    }

    const passcode = req.body?.passcode;
    const check = validatePasswordStrength(passcode);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const { hash, salt } = hashSecret(passcode as string);
    db.adminBootstrapHash = hash;
    db.adminBootstrapSalt = salt;

    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (user) user.role = 'admin';
    saveDb(db);

    res.json({ ok: true, isAdmin: true });
  });

  app.post('/api/admin/unlock', authenticateRequest, (req: AuthedRequest, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const db = loadDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
    let valid = false;

    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.adminBootstrapHash && db.adminBootstrapSalt) {
      valid = verifySecret(passcode, db.adminBootstrapHash, db.adminBootstrapSalt);
    }

    if (!valid) {
      res.status(403).json({ error: 'Invalid admin passcode.' });
      return;
    }

    const user = db.users.find((u) => u.id === req.authCtx!.user.id);
    if (user) {
      user.role = 'admin';
      saveDb(db);
    }

    res.json({ ok: true, isAdmin: true });
  });

  app.get('/api/admin/releases', requireAdmin, (_req: AuthedRequest, res) => {
    const db = loadDb();
    const distribution: Record<string, number> = {};
    const platformCounts: Record<string, number> = {};

    for (const rep of Object.values(db.versionReports)) {
      distribution[rep.version] = (distribution[rep.version] || 0) + 1;
      platformCounts[rep.platform] = (platformCounts[rep.platform] || 0) + 1;
    }

    res.json({
      releaseConfig: db.releaseConfig,
      versionDistribution: distribution,
      platformCounts,
      totalTrackedDevices: Object.keys(db.versionReports).length,
      registeredUsersCount: db.users.length,
      notificationsFeed: db.notificationsFeed.slice(0, 15),
    });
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
      db.notificationsFeed = db.notificationsFeed.slice(0, 30);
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
      db.notificationsFeed = db.notificationsFeed.slice(0, 30);
    }

    saveDb(db);
    res.json({ ok: true, releaseConfig: db.releaseConfig });
  });

  const httpServer = http.createServer(app);

  // =========================================================
  // 8. VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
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
