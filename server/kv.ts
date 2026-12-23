export interface KvConfig {
  url: string;
  token: string;
}

export function getKvConfig(): KvConfig | null {
  const url = (
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ''
  ).trim();

  if (!url || !token) return null;
  return { url, token };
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
