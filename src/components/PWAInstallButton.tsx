import { useState } from 'react';
import { Download, ShieldCheck, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { reportAppDownload } from '../services/apiClient';
import { CLIENT_APP_VERSION } from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';

interface PWAInstallButtonProps {
  lang: LanguageCode;
  apkDownloadUrl?: string;
  apkSha256?: string;
  onNotify: (msg: string) => void;
}

export function PWAInstallButton({
  lang,
  apkDownloadUrl,
  apkSha256,
  onNotify,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onNotify(
          lang === 'te'
            ? 'మన సరుకులు యాప్ ఇన్‌స్టాల్ అవుతోంది!'
            : 'Installing Mana Grocery app!'
        );
      }
      return;
    }
    setShowGuide(true);
  };

  const handleApkDownloadClick = () => {
    try {
      const deviceId =
        localStorage.getItem('manaGrocery_device_id') ||
        `mg_${Date.now().toString(36)}`;
      void reportAppDownload(deviceId, 'apk', CLIENT_APP_VERSION).catch(() => {});
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#16834A] dark:text-[#42B875] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>{lang === 'te' ? 'యాప్ ఇన్‌స్టాల్' : 'Install App'}</span>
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
            className="w-full sm:max-w-md bg-white dark:bg-[#1D2922] rounded-t-3xl sm:rounded-2xl border border-[#E5EAE6] dark:border-[#344239] p-5 sm:p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="pwa-guide-title"
                    className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]"
                  >
                    {lang === 'te'
                      ? 'మీ ఫోన్‌లో యాప్ ఇన్‌స్టాల్ చేయండి'
                      : 'Install Mana Grocery on Your Phone'}
                  </h2>
                  <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE]">
                    {lang === 'te'
                      ? 'ఆఫ్‌లైన్ సపోర్ట్‌తో హోమ్ స్క్రీన్‌కు జోడించండి'
                      : 'Runs like a native mobile app with offline support'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close'}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5E6B63] dark:text-[#AAB7AE] hover:bg-[#E8F5EC] dark:hover:bg-[#121A16]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-4 text-sm text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'iPhone / iPad Safari సూచనలు:' : 'iPhone / iPad (Safari):'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
                  <li>Tap the <strong>Share</strong> icon in Safari’s bottom toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch Mana Grocery full-screen.</li>
                </ol>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-4 text-sm text-[#202B24] dark:text-[#F4F7F4] space-y-2">
                <p className="font-semibold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'Android Chrome / Edge సూచనలు:' : 'Android Chrome / Desktop:'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE]">
                  <li>Open this page directly in Chrome (outside embedded preview frames).</li>
                  <li>Tap the browser menu (<strong>⋮</strong>) at the top right.</li>
                  <li>
                    Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                </ol>
              </div>
            )}

            {apkDownloadUrl && (
              <div className="rounded-xl border border-[#16834A]/25 dark:border-[#344239] bg-[#E8F5EC] dark:bg-[#121A16] p-3.5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#16834A] dark:text-[#42B875]">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'te' ? 'Android APK డౌన్‌లోడ్' : 'Direct Android APK Download'}</span>
                </div>
                <a
                  href={apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleApkDownloadClick}
                  className="min-h-[42px] px-4 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-semibold inline-flex items-center justify-center gap-2"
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
