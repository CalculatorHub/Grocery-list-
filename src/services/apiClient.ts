import {
  AdminReleasesResponse,
  CLIENT_APP_VERSION,
  NotificationPrefs,
  OtpChallengeResponse,
  ReleaseConfigPayload,
  SecurityUser,
  VersionCheckResult,
} from '../types/appSecurity';
import { GroceryItem } from '../types/grocery';

// Session bearer token held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let onInactivityLogoutCallback: ((reason: string) => void) | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryToken;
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
      onInactivityLogoutCallback?.(payload.error || 'Logged out due to inactivity.');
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
// AUTH & SECURITY ENDPOINTS
// =========================================================
export function requestRegisterOtp(body: {
  name: string;
  email: string;
  phone: string;
  password: string;
  channel: 'email' | 'phone';
}): Promise<OtpChallengeResponse> {
  return apiFetch('/api/auth/register/request-otp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function verifyRegisterOtp(body: {
  challengeId: string;
  otp: string;
}): Promise<{ token: string; user: SecurityUser }> {
  const res = await apiFetch<{ token: string; user: SecurityUser }>(
    '/api/auth/register/verify-otp',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export function requestLoginOtp(body: {
  identifier: string;
  password: string;
}): Promise<OtpChallengeResponse> {
  return apiFetch('/api/auth/login/request-otp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function verifyLoginOtp(body: {
  challengeId: string;
  otp: string;
}): Promise<{ token: string; user: SecurityUser }> {
  const res = await apiFetch<{ token: string; user: SecurityUser }>(
    '/api/auth/login/verify-otp',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  setInMemoryAuthToken(res.token);
  return res;
}

export function requestForgotPasswordOtp(identifier: string): Promise<OtpChallengeResponse> {
  return apiFetch('/api/auth/forgot/request-otp', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  });
}

export function resetPasswordWithOtp(body: {
  challengeId: string;
  otp: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/auth/forgot/reset', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchCurrentSession(): Promise<{
  user: SecurityUser;
  activeDevicesCount: number;
}> {
  return apiFetch('/api/auth/session');
}

export function sendSessionHeartbeat(): Promise<{
  ok: boolean;
  inactivityTimeoutMinutes: number;
}> {
  return apiFetch('/api/auth/heartbeat', { method: 'POST' });
}

export function updateUserSecuritySettings(body: {
  inactivityTimeoutMinutes?: number;
  notificationPrefs?: Partial<NotificationPrefs>;
}): Promise<{ user: SecurityUser }> {
  return apiFetch('/api/auth/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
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

export async function deleteAccount(password: string): Promise<void> {
  await apiFetch('/api/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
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
// VERSION CHECK & ADMIN RELEASE MANAGEMENT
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

export function fetchAdminStatus(): Promise<{
  isAdmin: boolean;
  hasEnvPasscode: boolean;
  needsFirstRunSetup: boolean;
}> {
  return apiFetch('/api/admin/status');
}

export function claimAdminPasscode(passcode: string): Promise<{ ok: boolean; isAdmin: boolean }> {
  return apiFetch('/api/admin/claim-passcode', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export function unlockAdminConsole(passcode: string): Promise<{ ok: boolean; isAdmin: boolean }> {
  return apiFetch('/api/admin/unlock', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export function fetchAdminReleases(): Promise<AdminReleasesResponse> {
  return apiFetch('/api/admin/releases');
}

export function publishAdminRelease(
  payload: ReleaseConfigPayload & { publishNotification: boolean }
): Promise<{ ok: boolean; releaseConfig: ReleaseConfigPayload }> {
  return apiFetch('/api/admin/releases', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
