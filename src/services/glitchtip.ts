/**
 * Optional GlitchTip (Sentry-compatible) error tracking helper.
 * Activates only when VITE_GLITCHTIP_DSN is configured.
 */
interface ParsedDsn {
  endpoint: string;
  publicKey: string;
}

function parseDsn(raw: string): ParsedDsn | null {
  try {
    const u = new URL(raw);
    const projectId = u.pathname.replace(/^\/+|\/+$/g, '');
    if (!u.username || !projectId) return null;
    return {
      publicKey: u.username,
      endpoint: `${u.protocol}//${u.host}/api/${projectId}/store/`,
    };
  } catch {
    return null;
  }
}

export function reportToGlitchTip(
  error: unknown,
  context?: Record<string, unknown>
): void {
  const rawDsn = (import.meta.env.VITE_GLITCHTIP_DSN || '').trim();
  if (!rawDsn) return;
  const parsed = parseDsn(rawDsn);
  if (!parsed) return;

  const errObj =
    error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');

  const payload = {
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: 'error',
    message: errObj.message,
    extra: context || {},
    exception: {
      values: [
        {
          type: errObj.name || 'Error',
          value: errObj.message,
        },
      ],
    },
  };

  void fetch(parsed.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}`,
    },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {
    // non-fatal telemetry failure
  });
}

export function initGlitchTip(): void {
  if (typeof window === 'undefined') return;
  const rawDsn = (import.meta.env.VITE_GLITCHTIP_DSN || '').trim();
  if (!rawDsn) return;

  window.addEventListener('error', (event) => {
    reportToGlitchTip(event.error || event.message, {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportToGlitchTip(event.reason, { type: 'unhandledrejection' });
  });
}
