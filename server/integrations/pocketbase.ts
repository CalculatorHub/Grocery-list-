export interface PocketBaseConfig {
  url: string;
}

export function getPocketBaseConfig(): PocketBaseConfig | null {
  const url = (process.env.POCKETBASE_URL || '').trim().replace(/\/+$/, '');
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { url: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return null;
  }
}

export function isPocketBaseConfigured(): boolean {
  return getPocketBaseConfig() !== null;
}

export async function pocketBaseRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T | null> {
  const cfg = getPocketBaseConfig();
  if (!cfg) return null;

  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = (process.env.POCKETBASE_ADMIN_TOKEN || '').trim();
  if (token) {
    headers.set('Authorization', token);
  }

  const resp = await fetch(`${cfg.url}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error(`PocketBase request failed (${resp.status}) on ${path}`);
  }
  return (await resp.json()) as T;
}
