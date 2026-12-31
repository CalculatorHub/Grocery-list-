export interface KvConfig {
  url: string;
  token: string;
}

let warnedInvalidKvUrl = false;

function validatePublicKvHttpsUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || !host.includes('.')) return null;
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
        return null;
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
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getKvConfig(): KvConfig | null {
  const rawUrl = (
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    ''
  ).trim();
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ''
  ).trim();

  if (!rawUrl || !token) return null;

  const validatedUrl = validatePublicKvHttpsUrl(rawUrl);
  if (!validatedUrl) {
    if (!warnedInvalidKvUrl) {
      warnedInvalidKvUrl = true;
      console.warn(
        '[KV] Ignoring invalid KV_REST_API_URL / UPSTASH_REDIS_REST_URL (must be a public https:// URL). Falling back to local storage.'
      );
    }
    return null;
  }

  return { url: validatedUrl, token };
}

export function isKvConfigured(): boolean {
  return getKvConfig() !== null;
}

async function kvFetch(
  pathSuffix: string,
  init: RequestInit = {}
): Promise<unknown> {
  const cfg = getKvConfig();
  if (!cfg) return null;

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${cfg.token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(`${cfg.url}${pathSuffix}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error(`KV request failed with status ${resp.status}`);
  }
  return resp.json();
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const data = (await kvFetch(`/get/${encodeURIComponent(key)}`)) as {
    result?: string | null;
  } | null;
  if (!data || typeof data.result !== 'string' || !data.result) {
    return null;
  }
  return JSON.parse(data.result) as T;
}

export async function kvSetJson(key: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  await kvFetch(`/set/${encodeURIComponent(key)}`, {
    method: 'POST',
    body: JSON.stringify([serialized]),
  });
}

/**
 * Atomic sliding/fixed-window counter using Upstash/Vercel KV REST pipeline.
 * Returns true if the request is within `maxRequests` for `windowMs`.
 */
export async function kvCheckRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<boolean> {
  const cfg = getKvConfig();
  if (!cfg) return true;

  const redisKey = `mg:rl:${key}`;
  const results = (await kvFetch('/pipeline', {
    method: 'POST',
    body: JSON.stringify([
      ['INCR', redisKey],
      ['PEXPIRE', redisKey, String(Math.max(1000, windowMs)), 'NX'],
    ]),
  })) as Array<{ result?: number }> | null;

  const count = Number(results?.[0]?.result);
  if (!Number.isFinite(count)) return true;
  return count <= maxRequests;
}
