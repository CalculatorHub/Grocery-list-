import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { isKvConfigured, kvCheckRateLimit } from './kv.ts';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
let warnedShortSessionSecret = false;
let warnedMissingVaultKey = false;

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

export function isSessionSecretFromEnv(): boolean {
  const configured = process.env.SESSION_SECRET?.trim();
  return Boolean(configured && configured.length >= 16);
}

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || '').toLowerCase();
}

export function getConfiguredAdminPassword(): string {
  return (
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_ACCESS_KEY?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    ''
  );
}

export function getConfiguredAdminPasswordHash(): string {
  return process.env.ADMIN_PASSWORD_HASH?.trim() || '';
}

export function getConfiguredAdminPin(): string {
  return (
    process.env.ADMIN_PIN?.trim() ||
    process.env.ADMIN_MFA_KEY?.trim() ||
    ''
  );
}

export function getConfiguredAdminPinHash(): string {
  return process.env.ADMIN_PIN_HASH?.trim() || '';
}

export function getConfiguredAdminPinSalt(): string {
  return process.env.ADMIN_PIN_SALT?.trim() || '';
}

export function getConfiguredAdminMfaKey(): string {
  return getConfiguredAdminPin();
}

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    if (configured.length < 32 && !warnedShortSessionSecret) {
      warnedShortSessionSecret = true;
      console.warn(
        '[security] SESSION_SECRET is shorter than 32 characters; use at least 32 random bytes in production.'
      );
    }
    return configured;
  }
  if (isProductionRuntime()) {
    if (!warnedShortSessionSecret) {
      warnedShortSessionSecret = true;
      console.warn(
        '[security] SESSION_SECRET is not set (>= 16 chars). Using a derived fallback secret; set SESSION_SECRET (>= 32 random chars) in your production environment variables.'
      );
    }
    const envEmail = getAdminEmail();
    const envPw = getConfiguredAdminPassword() || getConfiguredAdminPasswordHash();
    const envPin = getConfiguredAdminPin() || getConfiguredAdminPinHash();
    const vercelSeed = `${process.env.VERCEL_PROJECT_ID || ''}|${process.env.VERCEL_ORG_ID || ''}|${process.env.VERCEL_URL || ''}`;
    if (envEmail || envPw || envPin || vercelSeed !== '||') {
      return crypto
        .createHmac('sha256', 'mana-grocery-serverless-session-key-v1')
        .update([envEmail, envPw, envPin, vercelSeed].join('|'))
        .digest('hex');
    }
  }
  return FALLBACK_SESSION_SECRET;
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

export function getAdminEnvDiagnostics(): AdminEnvDiagnostics {
  const adminEmailConfigured = Boolean(getAdminEmail());
  const adminPasswordConfigured = Boolean(
    getConfiguredAdminPassword() || getConfiguredAdminPasswordHash()
  );
  const adminPinConfigured = Boolean(
    getConfiguredAdminPin() || (getConfiguredAdminPinHash() && getConfiguredAdminPinSalt())
  );
  const sessionSecretConfigured = isSessionSecretFromEnv();
  return {
    runtime:
      process.env.VERCEL || process.env.VERCEL_ENV ? 'vercel-serverless' : 'node-server',
    vercelEnv: process.env.VERCEL_ENV || null,
    adminEmailConfigured,
    adminPasswordConfigured,
    adminPinConfigured,
    sessionSecretConfigured,
    allAdminSecretsConfigured:
      adminEmailConfigured && adminPasswordConfigured && adminPinConfigured,
  };
}

export function hashPasswordBcrypt(plain: string): string {
  return bcrypt.hashSync(plain, 12);
}

export function verifyPasswordBcrypt(plain: string, hash: string): boolean {
  if (!plain || !hash) return false;
  try {
    return bcrypt.compareSync(plain, hash);
  } catch {
    return false;
  }
}

export async function hashPasswordBcryptAsync(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPasswordBcryptAsync(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

export function hashSecret(plain: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifySecret(plain: string, expectedHash: string, salt: string): boolean {
  if (!plain || !expectedHash || !salt) return false;
  const { hash } = hashSecret(plain, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function constantTimeEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function signStatelessToken(prefix: string, payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signingInput = `${prefix}.${body}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${sig}`;
}

export function verifyStatelessToken<T extends Record<string, unknown>>(
  prefix: string,
  token: string
): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== prefix || !parts[1] || !parts[2]) {
    return null;
  }
  const signingInput = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(signingInput)
    .digest('base64url');
  const a = Buffer.from(parts[2], 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!decoded || typeof decoded !== 'object') return null;
    return decoded as T;
  } catch {
    return null;
  }
}

export function sanitizeText(value: unknown, maxLength = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function normalizeEmail(value: unknown): string {
  const s = sanitizeText(value, 160).toLowerCase();
  if (!s) return '';
  const emailRegex = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
  return emailRegex.test(s) ? s : '';
}

export function validateStrongPassword(password: unknown): { valid: boolean; reason?: string } {
  if (typeof password !== 'string') {
    return { valid: false, reason: 'Password is required.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { valid: false, reason: 'Password must be between 8 and 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one lowercase letter.' };
  }
  if (!/\d/.test(password)) {
    return { valid: false, reason: 'Password must include at least one number.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return {
      valid: false,
      reason: 'Password must include at least one special character (e.g. !@#$%).',
    };
  }
  return { valid: true };
}

export function sanitizeAvatarUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 200000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return validateHttpsUrl(trimmed);
}

export function isValidSemver(version: unknown): version is string {
  if (typeof version !== 'string') return false;
  return /^\d+\.\d+\.\d+$/.test(version.trim());
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function validateHttpsUrl(url: unknown): string {
  const s = sanitizeText(url, 500);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (ipv4Match) {
      const a = Number(ipv4Match[1]);
      const b = Number(ipv4Match[2]);
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return '';
      }
    }
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd')
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function isValidSha256(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed === '' || /^[a-fA-F0-9]{64}$/.test(trimmed);
}

export function maskSecretValue(val: string | undefined | null): string {
  if (!val || !val.trim()) return 'Not Configured';
  const trimmed = val.trim();
  if (trimmed.length <= 6) return '••••••';
  return `••••••••${trimmed.slice(-4)}`;
}

export function maskIpAddress(ip: string): string {
  const clean = sanitizeText(ip, 64);
  if (!clean) return 'unknown';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.***.${parts[3]}`;
    }
  }
  if (clean.includes(':')) {
    const parts = clean.split(':');
    return `${parts.slice(0, 2).join(':')}:****:${parts[parts.length - 1]}`;
  }
  return clean;
}

export function maskEmailForLog(email: string | undefined | null): string {
  const clean = sanitizeText(email, 160).toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return 'unknown';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (!domain) return 'unknown';
  const prefix = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export function getActiveVaultKeyVersion(): string {
  const custom = process.env.VAULT_MASTER_KEY?.trim();
  return custom && custom.length >= 16 ? 'v2-master' : 'v2-derived';
}

function deriveVaultKey(): Buffer {
  const master = process.env.VAULT_MASTER_KEY?.trim();
  if (master && master.length >= 16) {
    return crypto.createHash('sha256').update(`mana-grocery-vault-master-v2|${master}`).digest();
  }
  if (!warnedMissingVaultKey) {
    warnedMissingVaultKey = true;
    console.warn(
      '[security] VAULT_MASTER_KEY is unset; deriving domain-separated vault key from SESSION_SECRET.'
    );
  }
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update('mana-grocery-vault-encryption-key-v2')
    .digest();
}

export function encryptVaultSecret(plain: string): {
  cipher: string;
  iv: string;
  authTag: string;
  keyVersion: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    cipher: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion: getActiveVaultKeyVersion(),
  };
}

// Sliding-window rate limiter (in-memory fallback + distributed KV when configured)
const rateBuckets = new Map<string, number[]>();
const MAX_RATE_BUCKET_KEYS = 10000;
const RATE_BUCKET_SWEEP_THRESHOLD = 2000;

function pruneRateBuckets(now: number, windowMs: number): void {
  const maxAge = Math.max(windowMs, 15 * 60 * 1000);
  for (const [k, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((ts) => now - ts < maxAge);
    if (active.length === 0) {
      rateBuckets.delete(k);
    } else if (active.length !== timestamps.length) {
      rateBuckets.set(k, active);
    }
  }
  if (rateBuckets.size > MAX_RATE_BUCKET_KEYS) {
    const overflow = rateBuckets.size - MAX_RATE_BUCKET_KEYS;
    let removed = 0;
    for (const k of rateBuckets.keys()) {
      rateBuckets.delete(k);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > RATE_BUCKET_SWEEP_THRESHOLD) {
    pruneRateBuckets(now, windowMs);
  }
  const existing = rateBuckets.get(key) || [];
  const active = existing.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    rateBuckets.set(key, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(key, active);
  return true;
}

export async function checkRateLimitAsync(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<boolean> {
  if (isKvConfigured()) {
    try {
      return await kvCheckRateLimit(key, maxRequests, windowMs);
    } catch (error) {
      console.error('KV rate-limit check failed, falling back to in-memory:', error);
    }
  }
  return checkRateLimit(key, maxRequests, windowMs);
}

// Cryptographic Firebase Google ID Token RS256 verification (for optional Admin MFA)
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function readFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      return sanitizeText(parsed.projectId, 120);
    }
  } catch {
    // ignore
  }
  return '';
}

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(8000) }
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Google verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const match = /max-age=(\d+)/i.exec(cc);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = certs;
  certsExpiresAt = Date.now() + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

export async function verifyFirebaseGoogleIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}> {
  const projectId = readFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on the server.');
  }

  const segments = idToken.split('.');
  if (segments.length !== 3) {
    throw new Error('Malformed identity token.');
  }

  const [headerB64, payloadB64, signatureB64] = segments;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const certs = await fetchGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Token signing certificate not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Identity token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) {
    throw new Error('Token issued-at timestamp invalid.');
  }

  const email = normalizeEmail(payload.email);
  if (!email || payload.email_verified !== true) {
    throw new Error('Verified email address is required.');
  }

  return {
    uid: sanitizeText(payload.sub, 128),
    email,
    name: sanitizeText(payload.name, 80) || email.split('@')[0],
    emailVerified: true,
  };
}
