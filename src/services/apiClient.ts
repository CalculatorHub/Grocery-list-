import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminSystemSettings,
  CLIENT_APP_VERSION,
  NotificationPrefs,
  ReleaseConfigPayload,
  ReleaseNotificationEvent,
  SimpleAccountUser,
  VersionCheckResult,
} from '../types/appSecurity';
import { GroceryItem } from '../types/grocery';

// Session bearer token held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let onInactivityLogoutCallback: ((reason: string) => void) | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function registerInactivityHandler(cb: (reason: string) => void): void {
  onInactivityLogoutCallback = cb;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'ManaGrocery');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && payload?.code === 'INACTIVITY_EXPIRED') {
      inMemoryToken = null;
      onInactivityLogoutCallback?.(payload.error || 'Session expired due to inactivity.');
    }
    const message =
      typeof payload?.error === 'string' && payload.error
        ? payload.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return payload as T;
}

// =========================================================
// SIMPLE PASSWORDLESS USER AUTH (NO OTP, NO PASSWORD)
// =========================================================
export async function quickSignInUser(body: {
  name: string;
  identifier: string;
}): Promise<{ token: string; user: SimpleAccountUser }> {
  const res = await apiFetch<{ token: string; user: SimpleAccountUser }>(
    '/api/auth/quick-login',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export async function googleSignInUser(
  idToken: string
): Promise<{ token: string; user: SimpleAccountUser }> {
  const res = await apiFetch<{ token: string; user: SimpleAccountUser }>(
    '/api/auth/google-login',
    {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export function fetchCurrentSession(): Promise<{ user: SimpleAccountUser }> {
  return apiFetch('/api/auth/session');
}

export function sendSessionHeartbeat(): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/heartbeat', { method: 'POST' });
}

export function updateUserNotificationPrefs(
  notificationPrefs: Partial<NotificationPrefs>
): Promise<{ user: SimpleAccountUser }> {
  return apiFetch('/api/auth/settings', {
    method: 'PATCH',
    body: JSON.stringify({ notificationPrefs }),
  });
}

export async function logoutCurrentSession(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    setInMemoryAuthToken(null);
  }
}

export async function logoutAllDevices(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout-all', { method: 'POST' });
  } finally {
    setInMemoryAuthToken(null);
  }
}

export async function deleteAccount(): Promise<void> {
  await apiFetch('/api/auth/delete-account', { method: 'POST' });
  setInMemoryAuthToken(null);
}

// =========================================================
// PROTECTED USER GROCERY LIST SYNC
// =========================================================
export function fetchUserCloudList(monthKey: string): Promise<{
  monthKey: string;
  record: { items: GroceryItem[]; monthlyBudget: number; updatedAt: string } | null;
}> {
  return apiFetch(`/api/user/lists/${encodeURIComponent(monthKey)}`);
}

export function saveUserCloudList(
  monthKey: string,
  items: GroceryItem[],
  monthlyBudget: number
): Promise<{
  monthKey: string;
  record: { items: GroceryItem[]; monthlyBudget: number; updatedAt: string };
}> {
  return apiFetch(`/api/user/lists/${encodeURIComponent(monthKey)}`, {
    method: 'PUT',
    body: JSON.stringify({ items, monthlyBudget }),
  });
}

// =========================================================
// VERSION CHECK & DOWNLOAD TELEMETRY
// =========================================================
export function checkApplicationVersion(
  installedVersion: string = CLIENT_APP_VERSION
): Promise<VersionCheckResult> {
  const params = new URLSearchParams({ installedVersion });
  return apiFetch(`/api/version/check?${params.toString()}`);
}

export function reportDeviceVersion(
  deviceId: string,
  version: string,
  platform: string
): Promise<{ ok: boolean }> {
  return apiFetch('/api/version/report', {
    method: 'POST',
    body: JSON.stringify({ deviceId, version, platform }),
  });
}

export function reportAppDownload(
  deviceId: string,
  channel: 'pwa' | 'apk',
  version: string = CLIENT_APP_VERSION
): Promise<{ ok: boolean }> {
  return apiFetch('/api/telemetry/download', {
    method: 'POST',
    body: JSON.stringify({ deviceId, channel, version }),
  });
}

// =========================================================
// DEDICATED ADMIN AUTHENTICATION & DASHBOARD APIS
// =========================================================
export function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return apiFetch('/api/admin/auth/status');
}

export async function adminSignInWithGoogle(
  idToken: string
): Promise<{ token: string; adminProfile: { name: string; email: string } }> {
  const res = await apiFetch<{ token: string; adminProfile: { name: string; email: string } }>(
    '/api/admin/auth/google',
    {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export async function adminClaimFirstRunKey(
  accessKey: string
): Promise<{ token: string; adminProfile: { name: string; email: string } }> {
  const res = await apiFetch<{ token: string; adminProfile: { name: string; email: string } }>(
    '/api/admin/auth/claim-key',
    {
      method: 'POST',
      body: JSON.stringify({ accessKey }),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export async function adminSignInWithKey(
  accessKey: string
): Promise<{ token: string; adminProfile: { name: string; email: string } }> {
  const res = await apiFetch<{ token: string; adminProfile: { name: string; email: string } }>(
    '/api/admin/auth/key',
    {
      method: 'POST',
      body: JSON.stringify({ accessKey }),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export async function adminLogout(): Promise<void> {
  try {
    await apiFetch('/api/admin/auth/logout', { method: 'POST' });
  } finally {
    setInMemoryAuthToken(null);
  }
}

export function fetchAdminDashboard(): Promise<AdminDashboardData> {
  return apiFetch('/api/admin/dashboard');
}

export function updateAdminUserStatus(
  userId: string,
  status: 'active' | 'blocked',
  reason?: string
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason }),
  });
}

export function revokeUserSessionsAdmin(userId: string): Promise<{ ok: boolean; revokedCount: number }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/revoke-sessions`, {
    method: 'POST',
  });
}

export function terminateSessionAdmin(sessionPrefix: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/sessions/${encodeURIComponent(sessionPrefix)}`, {
    method: 'DELETE',
  });
}

export function publishAdminRelease(
  payload: ReleaseConfigPayload & { publishNotification: boolean }
): Promise<{ ok: boolean; releaseConfig: ReleaseConfigPayload }> {
  return apiFetch('/api/admin/releases', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function broadcastAdminNotification(body: {
  title: string;
  body: string;
  type: 'announcement' | 'optional_update' | 'mandatory_update';
}): Promise<{ ok: boolean; event: ReleaseNotificationEvent }> {
  return apiFetch('/api/admin/notifications', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteAdminNotification(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function rotateAdminVaultSecret(
  secretId: string,
  customValue?: string
): Promise<{
  ok: boolean;
  secret: {
    id: string;
    name: string;
    maskedPreview: string;
    configured: boolean;
    lastRotatedAt: string;
    rotationCount: number;
  };
}> {
  return apiFetch(`/api/admin/secrets/${encodeURIComponent(secretId)}/rotate`, {
    method: 'POST',
    body: JSON.stringify({ value: customValue || '' }),
  });
}

export function updateAdminSystemSettings(
  settings: Partial<AdminSystemSettings>
): Promise<{ ok: boolean; systemSettings: AdminSystemSettings }> {
  return apiFetch('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
