import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Info,
  Loader2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { reportAppDownload } from '../services/apiClient';
import { CLIENT_APP_VERSION } from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';
import { getOrCreateDeviceId } from '../utils/deviceDetection';
import { appLogger } from '../utils/logger';

interface PWAInstallButtonProps {
  lang: LanguageCode;
  apkDownloadUrl?: string;
  apkSha256?: string;
  onNotify: (msg: string) => void;
}

function sanitizeSafeExternalUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function PWAInstallButton({
  lang,
  apkDownloadUrl,
  apkSha256,
  onNotify,
}: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    installStatus,
    installError,
    isIOS,
    isAndroidWebView,
    isEmbeddedFrame,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const announcedInstallRef = useRef(false);

  const safeApkUrl = sanitizeSafeExternalUrl(apkDownloadUrl);
  const directStandaloneUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  useEffect(() => {
    if (installStatus === 'installed' && !announcedInstallRef.current && !isInstalled) {
      announcedInstallRef.current = true;
    }
  }, [installStatus, isInstalled]);

  useEffect(() => {
    if (installStatus === 'installed' && !announcedInstallRef.current) {
      announcedInstallRef.current = true;
      onNotify(
        lang === 'te'
          ? 'మన కిరాణా యాప్ మీ పరికరంలో విజయవంతంగా ఇన్‌స్టాల్ అయింది!'
          : 'Mana Grocery app installed successfully!'
      );
    }
  }, [installStatus, lang, onNotify]);

  if (isInstalled) {
    return (
      <span
        className="min-h-[40px] px-3 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] border border-[#16834A]/25 dark:border-[#344239] text-[#105C37] dark:text-[#42B875] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        title={lang === 'te' ? 'యాప్ ఇన్‌స్టాల్ చేయబడింది' : 'Running as installed app'}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{lang === 'te' ? 'ఇన్‌స్టాల్ అయింది' : 'App Installed'}</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (installStatus === 'accepted_pending' || installStatus === 'prompting') {
      return;
    }

    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onNotify(
          lang === 'te'
            ? 'ఇన్‌స్టాలేషన్ పూర్తవుతోంది — దయచేసి వేచి ఉండండి...'
            : 'Confirming app installation...'
        );
        return;
      }
      if (outcome === 'dismissed') {
        onNotify(
          lang === 'te'
            ? 'యాప్ ఇన్‌స్టాలేషన్ రద్దు చేయబడింది. మీరు ఎప్పుడైనా మళ్లీ ఇన్‌స్టాల్ చేయవచ్చు.'
            : 'Install cancelled. You can install anytime from this button or browser menu.'
        );
        return;
      }
      if (outcome === 'error' || outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }

    setShowGuide(true);
  };

  const handleApkDownloadClick = () => {
    try {
      const deviceId = getOrCreateDeviceId();
      void reportAppDownload(deviceId, 'apk', CLIENT_APP_VERSION).catch((err) => {
        appLogger.warn('PWA', 'Unable to record APK download telemetry', { error: err });
      });
    } catch (err) {
      appLogger.warn('PWA', 'Failed reading device identifier for APK click', { error: err });
    }
  };

  const isWorking = installStatus === 'prompting' || installStatus === 'accepted_pending';

  return (
    <>
      <button
        type="button"
        disabled={isWorking}
        onClick={() => void handleClick()}
        aria-busy={isWorking}
        className="min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#16834A] dark:text-[#42B875] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] whitespace-nowrap shrink-0 transition-colors disabled:opacity-70"
      >
        {isWorking ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4" aria-hidden="true" />
        )}
        <span>
          {installStatus === 'accepted_pending'
            ? lang === 'te'
              ? 'ఇన్‌స్టాల్ అవుతోంది...'
              : 'Installing...'
            : lang === 'te'
            ? 'యాప్ ఇన్‌స్టాల్'
            : 'Install App'}
        </span>
      </button>

      {showGuide && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="w-full sm:max-w-md bg-white dark:bg-[#1D2922] rounded-t-3xl sm:rounded-2xl border border-[#E5EAE6] dark:border-[#344239] p-5 sm:p-6 flex flex-col gap-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="pwa-guide-title"
                    className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4] break-words"
                  >
                    {lang === 'te'
                      ? 'మీ పరికరంలో యాప్ ఇన్‌స్టాల్ చేయండి'
                      : 'Install Mana Grocery App'}
                  </h2>
                  <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE]">
                    {lang === 'te'
                      ? 'ఆఫ్‌లైన్ సపోర్ట్‌తో హోమ్ స్క్రీన్ నుండి నేరుగా తెరవండి'
                      : 'Launch from your home screen with offline support'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5E6B63] dark:text-[#AAB7AE] hover:bg-[#E8F5EC] dark:hover:bg-[#121A16] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {installError && (
              <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#3A1616] border border-[#FECACA] dark:border-[#632929] p-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{installError}</span>
              </div>
            )}

            {isEmbeddedFrame && (
              <div className="rounded-xl bg-[#FFF6EB] dark:bg-[#2F2417] border border-[#FF9F43]/40 p-3.5 text-xs text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#B45309] dark:text-[#FF9F43]">
                  {lang === 'te'
                    ? 'బ్రౌజర్ ట్యాబ్‌లో తెరవండి:'
                    : 'Open directly in browser to enable 1-tap install:'}
                </p>
                <p className="text-[#5E6B63] dark:text-[#AAB7AE]">
                  {lang === 'te'
                    ? 'ఈ యాప్ ప్రస్తుతం ప్రివ్యూ ఫ్రేమ్‌లో ఉంది. డైరెక్ట్ ఇన్‌స్టాల్ కోసం Chrome లేదా Safari లో తెరవండి.'
                    : 'This page is running inside an embedded preview frame. Open it directly in Chrome, Edge, or Safari to install.'}
                </p>
                <a
                  href={directStandaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-lg bg-[#FF9F43] text-[#202B24] font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'te' ? 'కొత్త ట్యాబ్‌లో తెరవండి' : 'Open in Browser Tab'}</span>
                </a>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-4 text-sm text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'iPhone / iPad Safari సూచనలు:' : 'iPhone / iPad (Safari):'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
                  <li>
                    {lang === 'te' ? (
                      <>
                        Safari క్రింది టూల్‌బార్‌లో <strong>Share</strong> బటన్‌ను నొక్కండి.
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> icon in Safari’s toolbar.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'te' ? (
                      <>
                        క్రిందికి స్క్రోల్ చేసి <strong>Add to Home Screen</strong> ఎంచుకోండి.
                      </>
                    ) : (
                      <>
                        Scroll down and tap <strong>Add to Home Screen</strong>.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'te' ? (
                      <>
                        పూర్తి-స్క్రీన్ యాప్ కోసం <strong>Add</strong> పై నొక్కండి.
                      </>
                    ) : (
                      <>
                        Tap <strong>Add</strong> to install Mana Grocery on your home screen.
                      </>
                    )}
                  </li>
                </ol>
              </div>
            ) : isAndroidWebView ? (
              <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-4 text-sm text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'Android యాప్ / వెబ్‌వ్యూ:' : 'Android In-App Browser:'}
                </p>
                <p className="text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
                  {lang === 'te'
                    ? 'నేరుగా ఇన్‌స్టాల్ చేయడానికి Chrome బ్రౌజర్‌లో ఈ లింక్‌ను తెరవండి లేదా క్రింది Android APK ని ఉపయోగించండి.'
                    : 'Open this URL in Google Chrome to install the web app directly, or download the verified Android APK below if available.'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-4 text-sm text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'Android Chrome / Desktop:' : 'Chrome / Edge / Desktop:'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
                  <li>
                    {lang === 'te'
                      ? 'Chrome లేదా Edge బ్రౌజర్‌లో ఈ పేజీని తెరవండి.'
                      : 'Open this page directly in Chrome or Edge.'}
                  </li>
                  <li>
                    {lang === 'te' ? (
                      <>
                        బ్రౌజర్ మెను (<strong>⋮</strong>) లేదా అడ్రస్ బార్‌లోని ఇన్‌స్టాల్ ఐకాన్‌పై నొక్కండి.
                      </>
                    ) : (
                      <>
                        Tap the browser menu (<strong>⋮</strong>) or the install icon in the address bar.
                      </>
                    )}
                  </li>
                  <li>
                    {lang === 'te' ? (
                      <>
                        <strong>Install app</strong> లేదా <strong>Add to Home screen</strong> ఎంచుకోండి.
                      </>
                    ) : (
                      <>
                        Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </div>
            )}

            {safeApkUrl && (
              <div className="rounded-xl border border-[#16834A]/25 dark:border-[#344239] bg-[#E8F5EC] dark:bg-[#121A16] p-3.5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#16834A] dark:text-[#42B875]">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'te' ? 'Android APK డౌన్‌లోడ్' : 'Direct Android APK Download'}</span>
                </div>
                <a
                  href={safeApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleApkDownloadClick}
                  className="min-h-[44px] px-4 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'te' ? 'Android APK డౌన్‌లోడ్' : 'Download Verified Android APK'}</span>
                </a>
                {apkSha256 && (
                  <p className="font-mono text-[10px] break-all text-[#5E6B63] dark:text-[#AAB7AE]">
                    SHA-256: {apkSha256}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[44px] w-full rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-semibold"
            >
              {lang === 'te' ? 'సరే, అర్థమైంది' : 'Got It'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
