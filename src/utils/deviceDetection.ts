import { DeviceTypeLabel, InstallStatusLabel, UserDeviceDetails } from '../types/appSecurity';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem('manaGrocery_device_id');
    if (existing) return existing;
    const generated = `mg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('manaGrocery_device_id', generated);
    return generated;
  } catch {
    return `mg_ephemeral_${Date.now().toString(36)}`;
  }
}

export function isAndroidWebViewClient(ua: string): boolean {
  if (!/android/i.test(ua)) return false;
  return /;\s*wv\)/i.test(ua) || /\bversion\/\d+\.\d+.*chrome\//i.test(ua);
}

export function detectClientDeviceDetails(): UserDeviceDetails {
  if (typeof window === 'undefined') {
    return {
      deviceType: 'Desktop',
      osInfo: 'Unknown OS',
      browserInfo: 'Web Browser',
      deviceInfo: 'Desktop Browser',
      installStatus: 'Browser Visit',
    };
  }

  const ua = window.navigator.userAgent || '';
  const low = ua.toLowerCase();

  let deviceType: DeviceTypeLabel = 'Desktop';
  if (/android/.test(low)) {
    deviceType = 'Android';
  } else if (/iphone|ipad|ipod/.test(low)) {
    deviceType = 'iOS';
  }

  let osInfo = 'Unknown OS';
  if (/android/i.test(ua)) {
    const m = ua.match(/Android\s([\d.]+)/i);
    osInfo = m ? `Android ${m[1]}` : 'Android';
  } else if (/iphone|ipad|ipod/i.test(ua)) {
    const m = ua.match(/OS\s([\d_]+)/i);
    osInfo = m ? `iOS ${m[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/windows nt/i.test(ua)) {
    osInfo = 'Windows';
  } else if (/mac os x/i.test(ua)) {
    osInfo = 'macOS';
  } else if (/linux/i.test(ua)) {
    osInfo = 'Linux';
  }

  const isWebView = isAndroidWebViewClient(ua);

  let browserInfo = 'Web Browser';
  if (isWebView) {
    browserInfo = 'Android WebView';
  } else if (/edg\//i.test(ua)) {
    browserInfo = 'Microsoft Edge';
  } else if (/opr\//i.test(ua) || /opera/i.test(ua)) {
    browserInfo = 'Opera';
  } else if (/samsungbrowser/i.test(ua)) {
    browserInfo = 'Samsung Internet';
  } else if (/chrome|crios/i.test(ua)) {
    browserInfo = 'Chrome';
  } else if (/firefox|fxios/i.test(ua)) {
    browserInfo = 'Firefox';
  } else if (/safari/i.test(ua)) {
    browserInfo = 'Safari';
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const installStatus: InstallStatusLabel = isStandalone
    ? 'PWA Installed'
    : isWebView
    ? 'Android WebView'
    : 'Browser Visit';

  return {
    deviceType,
    osInfo,
    browserInfo,
    deviceInfo: `${deviceType} · ${osInfo} · ${browserInfo}`,
    installStatus,
  };
}
