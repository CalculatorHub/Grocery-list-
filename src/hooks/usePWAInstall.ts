import { useEffect, useState } from 'react';
import { reportAppDownload } from '../services/apiClient';
import { CLIENT_APP_VERSION } from '../types/appSecurity';
import { getOrCreateDeviceId } from '../utils/deviceDetection';
import { appLogger } from '../utils/logger';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PWAInstallStatus =
  | 'idle'
  | 'prompting'
  | 'accepted_pending'
  | 'installed'
  | 'dismissed'
  | 'error';

interface SharedPWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  installStatus: PWAInstallStatus;
  installError: string | null;
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectPlatformFlags() {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isAndroidWebView: false,
      isEmbeddedFrame: false,
    };
  }
  const ua = window.navigator.userAgent || '';
  const uaLow = ua.toLowerCase();
  const isIPadDesktopMode =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(uaLow) || isIPadDesktopMode;
  const isAndroid = /android/.test(uaLow);
  const isAndroidWebView =
    isAndroid && (/;\s*wv\)/i.test(ua) || /\bversion\/\d+\.\d+.*chrome\//i.test(ua));
  let isEmbeddedFrame = false;
  try {
    isEmbeddedFrame = window.self !== window.top;
  } catch {
    isEmbeddedFrame = true;
  }
  return { isIOS, isAndroid, isAndroidWebView, isEmbeddedFrame };
}

const initialInstalled = detectStandaloneMode();
let sharedState: SharedPWAState = {
  deferredPrompt: null,
  isInstalled: initialInstalled,
  installStatus: initialInstalled ? 'installed' : 'idle',
  installError: null,
};

const subscribers = new Set<(next: SharedPWAState) => void>();
let globalListenersAttached = false;

function notifySubscribers() {
  const snapshot: SharedPWAState = { ...sharedState };
  subscribers.forEach((listener) => listener(snapshot));
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    sharedState = {
      ...sharedState,
      deferredPrompt: e as BeforeInstallPromptEvent,
      installStatus: sharedState.isInstalled ? 'installed' : 'idle',
      installError: null,
    };
    appLogger.info('PWA', 'Native browser install prompt captured');
    notifySubscribers();
  };

  const handleAppInstalled = () => {
    sharedState = {
      deferredPrompt: null,
      isInstalled: true,
      installStatus: 'installed',
      installError: null,
    };
    appLogger.info('PWA', 'Application installation confirmed by platform');
    notifySubscribers();
    void reportAppDownload(getOrCreateDeviceId(), 'pwa', CLIENT_APP_VERSION).catch((err) => {
      appLogger.warn('PWA', 'Unable to record PWA installation telemetry', { error: err });
    });
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        sharedState = {
          ...sharedState,
          deferredPrompt: null,
          isInstalled: true,
          installStatus: 'installed',
          installError: null,
        };
        notifySubscribers();
      }
    };
    mq.addEventListener('change', handleDisplayModeChange);
  }
}

// Capture beforeinstallprompt immediately at module load before auth hydration gates mount UI
attachGlobalListeners();

export function usePWAInstall() {
  const [state, setState] = useState<SharedPWAState>(() => ({ ...sharedState }));
  const [platform] = useState(() => detectPlatformFlags());

  useEffect(() => {
    attachGlobalListeners();
    const standaloneNow = detectStandaloneMode();
    if (standaloneNow && !sharedState.isInstalled) {
      sharedState = {
        ...sharedState,
        isInstalled: true,
        installStatus: 'installed',
      };
    }
    setState({ ...sharedState });

    const listener = (next: SharedPWAState) => setState(next);
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable' | 'error'> => {
    const promptEvent = sharedState.deferredPrompt;
    if (!promptEvent) {
      return 'unavailable';
    }

    sharedState = {
      ...sharedState,
      installStatus: 'prompting',
      installError: null,
    };
    notifySubscribers();

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      // Chromium install prompt objects are single-use after prompt()/userChoice resolves
      if (outcome === 'accepted') {
        sharedState = {
          ...sharedState,
          deferredPrompt: null,
          installStatus: 'accepted_pending',
          installError: null,
        };
        notifySubscribers();
        return 'accepted';
      }

      sharedState = {
        ...sharedState,
        deferredPrompt: null,
        installStatus: 'dismissed',
        installError: null,
      };
      appLogger.info('PWA', 'User dismissed native install prompt');
      notifySubscribers();
      return 'dismissed';
    } catch (err) {
      sharedState = {
        ...sharedState,
        deferredPrompt: null,
        installStatus: 'error',
        installError: 'Unable to open browser installation prompt. Please use browser menu.',
      };
      appLogger.warn('PWA', 'Native install prompt failed', { error: err });
      notifySubscribers();
      return 'error';
    }
  };

  return {
    isInstallable: Boolean(state.deferredPrompt) && !state.isInstalled,
    isInstalled: state.isInstalled,
    installStatus: state.installStatus,
    installError: state.installError,
    isIOS: platform.isIOS,
    isAndroid: platform.isAndroid,
    isAndroidWebView: platform.isAndroidWebView,
    isEmbeddedFrame: platform.isEmbeddedFrame,
    install,
  };
}
