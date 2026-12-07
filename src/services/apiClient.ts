import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminSystemSettings,
  BroadcastNotificationType,
  CLIENT_APP_VERSION,
  NotificationPrefs,
  ReleaseConfigPayload,
  ReleaseNotificationEvent,
  UserAccountProfile,
  UserAccountStatus,
  VersionCheckResult,
} from '../types/appSecurity';
import { GroceryItem } from '../types/grocery';
import { detectClientDeviceDetails, getOrCreateDeviceId } from '../utils/deviceDetection';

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

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error(
      'Network connection problem. Please check your internet connection and try again.'
    );
  }

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && payload?.code === 'INACTIVITY_EXPIRED') {
      inMemoryToken = null;
      onInactivityLogoutCallback?.(payload.error || 'Session expired due to inactivity.');
    }
    let message: string;
    if (typeof payload?.error === 'string' && payload.error) {
      message = payload.error;
    } else if (res.status === 404 && path.includes('/auth/register')) {
      message =
        'Registration service unavailable (HTTP 404). Backend registration endpoint could not be reached.';
    } else if (res.status === 404 || res.status === 502 || res.status === 503) {
      message = `Service unavailable (HTTP ${res.status}). Please try again when the server is reachable.`;
    } else {
      message = `Request failed (${res.status})`;
    }
    throw new Error(message);
  }

  return payload as T;
}

export function checkApiHealth(): Promise<{
  ok: boolean;
  service: string;
  authProvider: string;
  version: string;
}> {
  return apiFetch('/api/health');
}

// =========================================================
// USER REGISTRATION & LOGIN (NO OTP — EMAIL + BCRYPT PASSWORD)
// =========================================================
export async function registerUser(body: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ token: string; user: UserAccountProfile }> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{ token: string; user: UserAccountProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      installedVersion: CLIENT_APP_VERSION,
      ...device,
    }),
  });
  setInMemoryAuthToken(res.token);
  return res;
}

export async function loginUser(body: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ token: string; user: UserAccountProfile }> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{ token: string; user: UserAccountProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      installedVersion: CLIENT_APP_VERSION,
      ...device,
    }),
  });
  setInMemoryAuthToken(res.token);
  return res;
}

export function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  emailDeliveryConfigured: boolean;
  emailSent?: boolean;
  message: string;
  previewResetLink?: string;
}> {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset(body: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchCurrentSession(): Promise<{ user: UserAccountProfile }> {
  return apiFetch('/api/auth/session');
}

export function sendSessionHeartbeat(): Promise<{ ok: boolean }> {
  return apiFetch('/api/auth/heartbeat', { method: 'POST' });
}

export function updateUserProfile(body: {
  name?: string;
  avatarUrl?: string;
  notificationPrefs?: Partial<NotificationPrefs>;
}): Promise<{ user: UserAccountProfile }> {
  return apiFetch('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function changeUserPassword(body: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/auth/change-password', {
    method: 'POST',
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
// ISOLATED USER GROCERY LISTS & SHOPPING HISTORY
// =========================================================
export function fetchAllUserCloudLists(): Promise<{
  lists: Record<string, { items: GroceryItem[]; monthlyBudget: number; updatedAt: string }>;
}> {
  return apiFetch('/api/user/lists');
}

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
// VERSION CHECK, AUTOMATIC TELEMETRY & DOWNLOAD TRACKING
// =========================================================
export function checkApplicationVersion(
  installedVersion: string = CLIENT_APP_VERSION
): Promise<VersionCheckResult> {
  const params = new URLSearchParams({ installedVersion });
  return apiFetch(`/api/version/check?${params.toString()}`);
}

export function checkinDeviceTelemetry(
  version: string = CLIENT_APP_VERSION
): Promise<{ ok: boolean }> {
  const deviceId = getOrCreateDeviceId();
  const device = detectClientDeviceDetails();
  return apiFetch('/api/telemetry/checkin', {
    method: 'POST',
    body: JSON.stringify({
      deviceId,
      version,
      ...device,
    }),
  });
}

export function reportAppDownload(
  deviceId: string,
  channel: 'pwa' | 'apk',
  version: string = CLIENT_APP_VERSION
): Promise<{ ok: boolean }> {
  const device = detectClientDeviceDetails();
  return apiFetch('/api/telemetry/download', {
    method: 'POST',
    body: JSON.stringify({
      deviceId,
      channel,
      version,
      ...device,
    }),
  });
}

// =========================================================
// DEDICATED ADMIN AUTHENTICATION & DASHBOARD APIS
// =========================================================
export function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return apiFetch('/api/admin/auth/status');
}

export async function adminFirstRunSetup(body: {
  name: string;
  email: string;
  password: string;
  mfaPasskey: string;
}): Promise<{
  token: string;
  adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
}> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{
    token: string;
    adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
  }>('/api/admin/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ ...body, ...device }),
  });
  setInMemoryAuthToken(res.token);
  return res;
}

export async function adminSignInWithCredentials(body: {
  email: string;
  password: string;
  mfaPasskey: string;
}): Promise<{
  token: string;
  adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
}> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{
    token: string;
    adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
  }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ ...body, ...device }),
  });
  setInMemoryAuthToken(res.token);
  return res;
}

export async function adminSignInWithGoogle(idToken: string): Promise<{
  token: string;
  adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
}> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{
    token: string;
    adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
  }>('/api/admin/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken, ...device }),
  });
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

export function createAdminUser(body: {
  name: string;
  email: string;
  password: string;
  status: UserAccountStatus;
}): Promise<{ ok: boolean; userId: string }> {
  return apiFetch('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateAdminUser(
  userId: string,
  body: {
    name?: string;
    email?: string;
    status?: UserAccountStatus;
    statusReason?: string;
  }
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function adminInitiateUserPasswordReset(userId: string): Promise<{
  ok: boolean;
  emailDeliveryConfigured: boolean;
  emailSent: boolean;
  resetLink: string;
}> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/reset-password`, {
    method: 'POST',
  });
}

export function deleteAdminUser(userId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export function revokeUserSessionsAdmin(
  userId: string
): Promise<{ ok: boolean; revokedCount: number }> {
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
  type: BroadcastNotificationType;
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
  settings: Partial<AdminSystemSettings> & { newMfaPasskey?: string }
): Promise<{ ok: boolean; systemSettings: AdminSystemSettings }> {
  return apiFetch('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
