/**
 * Optional Better Auth client configuration helper.
 * Points to VITE_BETTER_AUTH_URL (defaults to same-origin /api/auth).
 */
export function getBetterAuthBaseUrl(): string {
  const configured = (import.meta.env.VITE_BETTER_AUTH_URL || '').trim().replace(/\/+$/, '');
  return configured || '/api/auth';
}

export function isBetterAuthEnabled(): boolean {
  return String(import.meta.env.VITE_AUTH_PROVIDER || '').toLowerCase() === 'better-auth';
}
