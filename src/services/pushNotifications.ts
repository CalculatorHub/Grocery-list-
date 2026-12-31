import { NotificationPrefs } from '../types/appSecurity';

const PREFS_KEY = 'manaGrocery_notify_prefs';
const SENT_NOTIFICATIONS_KEY = 'manaGrocery_notified_ids';

export function getLocalNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return { updates: true, announcements: true, pushEnabled: false };
    }
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      updates: typeof parsed.updates === 'boolean' ? parsed.updates : true,
      announcements: typeof parsed.announcements === 'boolean' ? parsed.announcements : true,
      pushEnabled: typeof parsed.pushEnabled === 'boolean' ? parsed.pushEnabled : false,
    };
  } catch {
    return { updates: true, announcements: true, pushEnabled: false };
  }
}

export function saveLocalNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isPushNotificationActuallyActive(pushEnabledPref: boolean): boolean {
  if (!pushEnabledPref) return false;
  return getNotificationPermissionState() === 'granted';
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'unsupported';
  }
}

export function hasAlreadyNotified(eventKey: string): boolean {
  try {
    const raw = localStorage.getItem(SENT_NOTIFICATIONS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.includes(eventKey);
  } catch {
    return false;
  }
}

export function markEventNotified(eventKey: string): void {
  try {
    const raw = localStorage.getItem(SENT_NOTIFICATIONS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [eventKey, ...(Array.isArray(list) ? list.filter((k) => k !== eventKey) : [])].slice(
      0,
      30
    );
    localStorage.setItem(SENT_NOTIFICATIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function dispatchAppNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'mana-grocery-update',
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}
