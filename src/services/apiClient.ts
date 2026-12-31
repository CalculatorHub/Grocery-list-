import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminSystemSettings,
  AdminUserActivityResponse,
  AdminUserDetailResponse,
  AdminUsersListResponse,
  BroadcastNotificationType,
  CLIENT_APP_VERSION,
  NotificationPrefs,
  ReleaseConfigPayload,
  ReleaseNotificationEvent,
  UserAccountProfile,
  UserAccountStatus,
  UserActivityType,
  VersionCheckResult,
} from '../types/appSecurity';
import { GroceryItem } from '../types/grocery';
import { detectClientDeviceDetails, getOrCreateDeviceId } from '../utils/deviceDetection';

// Separate session bearer tokens held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryUserToken: string | null = null;
let inMemoryAdminToken: string | null = null;
let hasActiveUserSession = false;
let onInactivityLogoutCallback: ((reason: string) => void) | null = null;
let onAdminSessionInvalidatedCallback: ((reason: string) => void) | null = null;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export class NetworkError extends Error {
  constructor(message = 'Network connection problem. Please check your internet connection and try again.') {
    super(message);
    this.name = 'NetworkError';
  }
}

export function isAuthRejectionError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403);
}

export function isTransientConnectivityError(err: unknown): boolean {
  if (err instanceof NetworkError) return true;
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 408 || err.status === 429 || err.status >= 500;
  }
  return true;
}

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryUserToken = token;
  hasActiveUserSession = Boolean(token);
}

export function markUserCookieSessionActive(active: boolean): void {
  hasActiveUserSession = active;
  if (!active) {
    inMemoryUserToken = null;
  }
}

export function setInMemoryAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
}

export function registerInactivityHandler(cb: (reason: string) => void): void {
  onInactivityLogoutCallback = cb;
}

export function registerAdminInvalidationHandler(cb: (reason: string) => void): void {
  onAdminSessionInvalidatedCallback = cb;
}

const PUBLIC_USER_AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/logout',
  '/api/auth/logout-all',
  '/api/auth/delete-account',
  '/api/auth/session',
]);

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isAdminApi = path.startsWith('/api/admin');
  const activeToken = isAdminApi ? inMemoryAdminToken : inMemoryUserToken;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'ManaGrocery');
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new NetworkError();
  }

  const rawText = await res.text().catch(() => '');
  let payload: Record<string, unknown> = {};
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      payload = {};
    }
  }

  if (!res.ok) {
    const code = typeof payload?.code === 'string' ? payload.code : undefined;

    if (res.status === 401) {
      if (isAdminApi) {
        if (!path.startsWith('/api/admin/auth/login-step1') && !path.startsWith('/api/admin/auth/verify-pin')) {
          inMemoryAdminToken = null;
          if (!path.startsWith('/api/admin/auth/status')) {
            onAdminSessionInvalidatedCallback?.(
              (typeof payload.error === 'string' && payload.error) ||
                'Administrator session expired or invalidated.'
            );
          }
        }
      } else if (!PUBLIC_USER_AUTH_PATHS.has(path)) {
        const hadSession = hasActiveUserSession;
        inMemoryUserToken = null;
        hasActiveUserSession = false;
        if (hadSession || code === 'INACTIVITY_EXPIRED') {
          onInactivityLogoutCallback?.(
            (typeof payload.error === 'string' && payload.error) ||
              'Your session expired. Please log in again.'
          );
        }
      }
    }

    let message: string;
    if (typeof payload?.error === 'string' && payload.error) {
      message = payload.error;
    } else if (typeof payload?.message === 'string' && payload.message) {
      message = payload.message;
    } else if (res.status === 403) {
      message = isAdminApi
        ? 'Request blocked before reaching the admin server (HTTP 403). Refresh the page, verify you have access to this app URL, or sign in again.'
        : 'Access forbidden (HTTP 403). The server or hosting proxy blocked this request. Refresh the page and try again.';
    } else if (res.status === 404 && path.includes('/auth/register')) {
      message =
        'Registration service unavailable (HTTP 404). Backend registration endpoint could not be reached.';
    } else if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
      message = `Service unavailable (HTTP ${res.status}). Please try again when the server is reachable.`;
    } else {
      message = `Request failed (${res.status})`;
    }
    throw new ApiError(message, res.status, code);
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
  loginMethod?: string;
}): Promise<{ token?: string; user: UserAccountProfile }> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{ token?: string; user: UserAccountProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      loginMethod: body.loginMethod || 'Email',
      installedVersion: CLIENT_APP_VERSION,
      ...device,
    }),
  });
  setInMemoryAuthToken(res.token ?? null);
  if (!res.token) {
    markUserCookieSessionActive(true);
  }
  return res;
}

export async function loginUser(body: {
  email: string;
  password: string;
  rememberMe: boolean;
  loginMethod?: string;
}): Promise<{ token?: string; user: UserAccountProfile }> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{ token?: string; user: UserAccountProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      loginMethod: body.loginMethod || 'Email',
      installedVersion: CLIENT_APP_VERSION,
      ...device,
    }),
  });
  setInMemoryAuthToken(res.token ?? null);
  if (!res.token) {
    markUserCookieSessionActive(true);
  }
  return res;
}

export function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  emailDeliveryConfigured: boolean;
  emailSent?: boolean;
  message: string;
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

export async function fetchCurrentSession(): Promise<{ user: UserAccountProfile }> {
  try {
    const res = await apiFetch<{ user: UserAccountProfile }>('/api/auth/session', {
      cache: 'no-store',
    });
    hasActiveUserSession = true;
    return res;
  } catch (err) {
    if (isAuthRejectionError(err)) {
      markUserCookieSessionActive(false);
    }
    throw err;
  }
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

export async function changeUserPassword(body: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; token?: string; message: string }> {
  const res = await apiFetch<{ ok: boolean; token?: string; message: string }>(
    '/api/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  if (res.token) {
    setInMemoryAuthToken(res.token);
  }
  return res;
}

export async function logoutCurrentSession(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setInMemoryAuthToken(null);
  } catch (err) {
    // If session already expired or was invalidated (HTTP 401), clear client token cleanly
    if (err instanceof ApiError && err.status === 401) {
      setInMemoryAuthToken(null);
      return;
    }
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (
      msg.includes('expired') ||
      msg.includes('unauthorized') ||
      msg.includes('invalidated') ||
      msg.includes('authentication required') ||
      msg.includes('log in again') ||
      msg.includes('(401)')
    ) {
      setInMemoryAuthToken(null);
      return;
    }
    throw err instanceof Error
      ? err
      : new Error('Unable to sign out right now. Please check your connection and try again.');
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

export function recordUserActivity(body: {
  type: UserActivityType;
  action: string;
  details: string;
  monthKey?: string;
  appVersion?: string;
}): Promise<{ ok: boolean; id?: string }> {
  if (!hasActiveUserSession && !inMemoryUserToken) {
    return Promise.resolve({ ok: false });
  }
  const device = detectClientDeviceDetails();
  return apiFetch('/api/user/activity', {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      appVersion: body.appVersion || CLIENT_APP_VERSION,
      ...device,
    }),
  });
}

// =========================================================
// VERSION CHECK, AUTOMATIC TELEMETRY & DOWNLOAD TRACKING
// =========================================================
function compareClientSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function isSafeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

interface StaticVersionJson {
  version?: unknown;
  latestVersion?: unknown;
  previousVersion?: unknown;
  minimumSupportedVersion?: unknown;
  androidApkVersion?: unknown;
  buildNumber?: unknown;
  commit?: unknown;
  deploymentStatus?: unknown;
  releaseNotes?: unknown;
  releaseNotesTe?: unknown;
  apkDownloadUrl?: unknown;
  updateMessage?: unknown;
  releaseDate?: unknown;
}

async function fetchStaticVersionConfig(): Promise<StaticVersionJson> {
  const res = await fetch(`/version.json?_=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Version config unavailable (${res.status})`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json') && !contentType.includes('text/plain')) {
    throw new Error('Invalid version configuration response.');
  }
  const data = (await res.json()) as StaticVersionJson;
  const verCandidate =
    typeof data?.version === 'string' && /^\d+\.\d+\.\d+$/.test(data.version.trim())
      ? data.version.trim()
      : typeof data?.latestVersion === 'string' && /^\d+\.\d+\.\d+$/.test(data.latestVersion.trim())
      ? data.latestVersion.trim()
      : '';
  if (!data || !verCandidate) {
    throw new Error('Malformed version configuration.');
  }
  return { ...data, latestVersion: verCandidate };
}

export async function checkApplicationVersion(
  installedVersion: string = CLIENT_APP_VERSION
): Promise<VersionCheckResult> {
  const params = new URLSearchParams({ installedVersion });

  const [staticRes, apiRes] = await Promise.allSettled([
    fetchStaticVersionConfig(),
    apiFetch<VersionCheckResult>(`/api/version/check?${params.toString()}`, {
      cache: 'no-store',
    }),
  ]);

  const staticCfg = staticRes.status === 'fulfilled' ? staticRes.value : null;
  const apiCfg = apiRes.status === 'fulfilled' ? apiRes.value : null;

  if (!staticCfg && !apiCfg) {
    throw new Error('Update check failed. Please try again.');
  }

  const staticLatest =
    staticCfg && typeof staticCfg.latestVersion === 'string'
      ? staticCfg.latestVersion.trim()
      : '';
  const apiLatest = apiCfg?.latestVersion || '';

  const latestVersion =
    staticLatest && apiLatest
      ? compareClientSemver(staticLatest, apiLatest) >= 0
        ? staticLatest
        : apiLatest
      : staticLatest || apiLatest || installedVersion;

  const minSupportedVersion =
    (staticCfg && typeof staticCfg.minimumSupportedVersion === 'string'
      ? staticCfg.minimumSupportedVersion.trim()
      : '') ||
    apiCfg?.minSupportedVersion ||
    '2.0.0';

  const updateAvailable = compareClientSemver(latestVersion, installedVersion) > 0;
  const belowMinimum = compareClientSemver(installedVersion, minSupportedVersion) < 0;
  const isMandatory = belowMinimum || Boolean(apiCfg?.isMandatory && updateAvailable);

  const apkDownloadUrl =
    isSafeHttpsUrl(apiCfg?.apkDownloadUrl) || isSafeHttpsUrl(staticCfg?.apkDownloadUrl);

  const releaseNotesEn =
    (staticCfg &&
    compareClientSemver(staticLatest || '0.0.0', apiLatest || '0.0.0') >= 0 &&
    typeof staticCfg.releaseNotes === 'string'
      ? staticCfg.releaseNotes.trim()
      : '') ||
    apiCfg?.releaseNotesEn ||
    (staticCfg && typeof staticCfg.releaseNotes === 'string' ? staticCfg.releaseNotes.trim() : '');

  const releaseNotesTe =
    (staticCfg && typeof staticCfg.releaseNotesTe === 'string'
      ? staticCfg.releaseNotesTe.trim()
      : '') ||
    apiCfg?.releaseNotesTe ||
    '';

  const releaseDate =
    (staticCfg && typeof staticCfg.releaseDate === 'string'
      ? staticCfg.releaseDate.trim()
      : '') ||
    apiCfg?.publishedAt ||
    '';

  const updateMessage =
    (staticCfg && typeof staticCfg.updateMessage === 'string'
      ? staticCfg.updateMessage.trim()
      : '') ||
    apiCfg?.updateMessage ||
    (updateAvailable ? `New version v${latestVersion} is available.` : 'You are using the latest version.');

  const buildNumber =
    (staticCfg && Number.isFinite(Number(staticCfg.buildNumber))
      ? Number(staticCfg.buildNumber)
      : undefined) ?? apiCfg?.buildNumber;

  const commit =
    (staticCfg && typeof staticCfg.commit === 'string' ? staticCfg.commit.trim() : '') ||
    apiCfg?.commit ||
    '';

  const previousVersion =
    (staticCfg && typeof staticCfg.previousVersion === 'string'
      ? staticCfg.previousVersion.trim()
      : '') ||
    apiCfg?.previousVersion ||
    '';

  const androidApkVersion =
    apiCfg?.androidApkVersion ||
    (staticCfg && typeof staticCfg.androidApkVersion === 'string'
      ? staticCfg.androidApkVersion.trim()
      : '');

  const deploymentStatus =
    apiCfg?.deploymentStatus ||
    (staticCfg && typeof staticCfg.deploymentStatus === 'string'
      ? staticCfg.deploymentStatus.trim()
      : 'deployed');

  return {
    installedVersion,
    version: latestVersion,
    latestVersion,
    previousVersion,
    androidApkVersion,
    buildNumber,
    commit,
    deploymentStatus,
    minSupportedVersion,
    updateAvailable,
    belowMinimum,
    isMandatory,
    mandatoryReason: apiCfg?.mandatoryReason || '',
    releaseNotesEn,
    releaseNotesTe,
    updateMessage,
    releaseDate,
    announcementTitle: apiCfg?.announcementTitle || '',
    announcementBody: apiCfg?.announcementBody || '',
    apkDownloadUrl,
    apkSha256: apiCfg?.apkSha256 || '',
    iosStoreUrl: apiCfg?.iosStoreUrl || '',
    publishedAt: releaseDate || apiCfg?.publishedAt || '',
    notificationsFeed: apiCfg?.notificationsFeed || [],
  };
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
// DEDICATED TWO-STEP ADMIN AUTH & DASHBOARD APIS
// =========================================================
export function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return apiFetch('/api/admin/auth/status');
}

export function adminLoginStep1(body: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  requiresPin: boolean;
  pinLength: number;
  expiresInSeconds: number;
  challengeToken: string;
}> {
  const device = detectClientDeviceDetails();
  return apiFetch('/api/admin/auth/login-step1', {
    method: 'POST',
    body: JSON.stringify({ ...body, ...device }),
  });
}

export async function adminVerifyPin(body: {
  pin: string;
  challengeToken: string;
}): Promise<{
  ok: boolean;
  token?: string;
  adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
}> {
  const device = detectClientDeviceDetails();
  const res = await apiFetch<{
    ok: boolean;
    token?: string;
    adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean };
  }>('/api/admin/auth/verify-pin', {
    method: 'POST',
    body: JSON.stringify({ ...body, ...device }),
  });
  setInMemoryAdminToken(res.token ?? null);
  return res;
}

export function adminRequestPinRecovery(challengeToken: string): Promise<{
  ok: boolean;
  sent: boolean;
  message: string;
}> {
  return apiFetch('/api/admin/auth/pin-recovery', {
    method: 'POST',
    body: JSON.stringify({ challengeToken }),
  });
}

export function adminRequestPasswordReset(email: string): Promise<{
  ok: boolean;
  smtpConfigured: boolean;
  message: string;
}> {
  return apiFetch('/api/admin/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function adminConfirmPasswordReset(body: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/admin/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function adminLogout(): Promise<void> {
  try {
    await apiFetch('/api/admin/auth/logout', { method: 'POST' });
  } finally {
    setInMemoryAdminToken(null);
  }
}

export function fetchAdminDashboard(): Promise<AdminDashboardData> {
  return apiFetch('/api/admin/dashboard');
}

export function fetchAdminUsers(params: {
  search?: string;
  status?: string;
  regWindow?: string;
  version?: string;
  device?: string;
  updateStatus?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminUsersListResponse> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.regWindow && params.regWindow !== 'all') qs.set('regWindow', params.regWindow);
  if (params.version && params.version !== 'all') qs.set('version', params.version);
  if (params.device && params.device !== 'all') qs.set('device', params.device);
  if (params.updateStatus && params.updateStatus !== 'all') qs.set('updateStatus', params.updateStatus);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString();
  return apiFetch(`/api/admin/users${query ? `?${query}` : ''}`);
}

export function fetchAdminUserDetail(userId: string): Promise<AdminUserDetailResponse> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`);
}

export function fetchAdminUserActivity(
  userId: string,
  params: { type?: string; page?: number; pageSize?: number } = {}
): Promise<AdminUserActivityResponse> {
  const qs = new URLSearchParams();
  if (params.type && params.type !== 'all') qs.set('type', params.type);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const query = qs.toString();
  return apiFetch(
    `/api/admin/users/${encodeURIComponent(userId)}/activity${query ? `?${query}` : ''}`
  );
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
