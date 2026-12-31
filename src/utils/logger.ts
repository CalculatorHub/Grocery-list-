type LogLevel = 'info' | 'warn' | 'error';

const recentLogTimestamps = new Map<string, number>();
const DEFAULT_COOLDOWN_MS = 5000;

const SENSITIVE_KEY_PATTERN = /(password|passkey|pin|token|secret|cookie|authorization|bearer|credential|email)/i;
const EMAIL_PATTERN = /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/gi;
const TOKEN_PATTERN = /(mg(?:usr|adm|ch|lk)1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|Bearer\s+[A-Za-z0-9._-]+)/gi;

function sanitizeString(raw: string): string {
  return raw
    .replace(EMAIL_PATTERN, '[redacted-email]')
    .replace(TOKEN_PATTERN, '[redacted-token]')
    .slice(0, 400);
}

function sanitizeContext(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 3) return '[max-depth]';
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message || 'Unknown error'),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => sanitizeContext(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = sanitizeContext(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function shouldEmit(dedupeKey: string, cooldownMs: number): boolean {
  const now = Date.now();
  const prev = recentLogTimestamps.get(dedupeKey) || 0;
  if (now - prev < cooldownMs) return false;
  recentLogTimestamps.set(dedupeKey, now);
  if (recentLogTimestamps.size > 100) {
    for (const [k, ts] of recentLogTimestamps.entries()) {
      if (now - ts > 60000) recentLogTimestamps.delete(k);
    }
  }
  return true;
}

function logMessage(
  level: LogLevel,
  scope: string,
  message: string,
  context?: Record<string, unknown>,
  cooldownMs = DEFAULT_COOLDOWN_MS
): void {
  const cleanMsg = sanitizeString(message);
  const key = `${level}:${scope}:${cleanMsg}`;
  if (!shouldEmit(key, cooldownMs)) return;

  const prefix = `[ManaGrocery:${scope}] ${cleanMsg}`;
  const safeContext = context ? sanitizeContext(context) : undefined;
  if (level === 'error') {
    if (safeContext !== undefined) {
      console.error(prefix, safeContext);
    } else {
      console.error(prefix);
    }
  } else if (level === 'warn') {
    if (safeContext !== undefined) {
      console.warn(prefix, safeContext);
    } else {
      console.warn(prefix);
    }
  } else if (import.meta.env.DEV) {
    if (safeContext !== undefined) {
      console.info(prefix, safeContext);
    } else {
      console.info(prefix);
    }
  }
}

export const appLogger = {
  info: (scope: string, message: string, context?: Record<string, unknown>, cooldownMs?: number) =>
    logMessage('info', scope, message, context, cooldownMs),
  warn: (scope: string, message: string, context?: Record<string, unknown>, cooldownMs?: number) =>
    logMessage('warn', scope, message, context, cooldownMs),
  error: (scope: string, message: string, context?: Record<string, unknown>, cooldownMs?: number) =>
    logMessage('error', scope, message, context, cooldownMs),
};
