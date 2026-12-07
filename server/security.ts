import crypto from 'node:crypto';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : FALLBACK_SESSION_SECRET;
}

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || 'webistehosting@gmail.com').toLowerCase();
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

export function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function sanitizeText(value: unknown, maxLength = 200): string {
  if (typeof value !== 'string') return '';
  // Strip ASCII control characters and trim
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function normalizeEmail(value: unknown): string {
  const s = sanitizeText(value, 160).toLowerCase();
  if (!s) return '';
  const emailRegex = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
  return emailRegex.test(s) ? s : '';
}

export function normalizePhone(value: unknown): string {
  const raw = sanitizeText(value, 30).replace(/[\s\-().]/g, '');
  if (!raw) return '';
  // Support 10-digit Indian numbers -> +91XXXXXXXXXX or E.164 +[1-9][0-9]{7,14}
  if (/^[6-9]\d{9}$/.test(raw)) {
    return `+91${raw}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(raw)) {
    return raw;
  }
  return '';
}

export function validatePasswordStrength(password: unknown): { valid: boolean; reason?: string } {
  if (typeof password !== 'string') {
    return { valid: false, reason: 'Password is required.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { valid: false, reason: 'Password must be between 8 and 128 characters.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      reason: 'Password must include at least one letter and one number.',
    };
  }
  return { valid: true };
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
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host === '169.254.169.254'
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

// Simple sliding-window rate limiter for auth & OTP routes
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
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
