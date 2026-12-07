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
        className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#B7E7CA] dark:border-[#2a593f] text-[#087849] dark:text-[#44c783] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E6F7ED] dark:hover:bg-[#20382b] whitespace-nowrap shrink-0 shadow-xs transition-colors"
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>{lang === 'te' ? 'యాప్ ఇన్‌స్టాల్ (Install)' : 'Install App'}</span>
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
            className="w-full sm:max-w-md bg-white dark:bg-[#101c16] rounded-t-3xl sm:rounded-2xl border border-[#dce5dd] dark:border-[#23352a] p-5 sm:p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-xl bg-[#dcfce7] dark:bg-[#193827] text-[#146c43] dark:text-[#44c783] inline-flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="pwa-guide-title"
                    className="text-base sm:text-lg font-bold text-[#142018] dark:text-[#e7efe9]"
                  >
                    {lang === 'te'
                      ? 'మీ ఫోన్‌లో యాప్ ఇన్‌స్టాల్ చేయండి'
                      : 'Install Mana Grocery on Your Phone'}
                  </h2>
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                    {lang === 'te'
                      ? 'Add to Home Screen (PWA Standalone App)'
                      : 'Runs like a native mobile app with offline support'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#526658] hover:bg-[#f2f6f3] dark:hover:bg-[#1a2b22]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="rounded-xl bg-[#f5faf6] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-4 text-sm text-[#142018] dark:text-[#e7efe9] space-y-2">
                <p className="font-semibold text-[#146c43] dark:text-[#44c783]">
                  {lang === 'te' ? 'iPhone / iPad Safari సూచనలు:' : 'iPhone / iPad (Safari):'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#425749] dark:text-[#b2c7b9]">
                  <li>Tap the <strong>Share</strong> icon in Safari’s bottom toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch Mana Grocery full-screen.</li>
                </ol>
              </div>
            ) : (
              <div className="rounded-xl bg-[#f5faf6] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-4 text-sm text-[#142018] dark:text-[#e7efe9] space-y-2">
                <p className="font-semibold text-[#146c43] dark:text-[#44c783]">
                  {lang === 'te' ? 'Android Chrome / Edge సూచనలు:' : 'Android Chrome / Desktop:'}
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-[#425749] dark:text-[#b2c7b9]">
                  <li>Open this page directly in Chrome (outside embedded preview frames).</li>
                  <li>Tap the browser menu (<strong>⋮</strong>) at the top right.</li>
                  <li>
                    Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                </ol>
              </div>
            )}

            {apkDownloadUrl && (
              <div className="rounded-xl border border-[#b9d9c6] dark:border-[#2a593f] bg-[#ecfdf3] dark:bg-[#13291d] p-3.5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#146c43] dark:text-[#44c783]">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Direct Android APK Download</span>
                </div>
                <a
                  href={apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleApkDownloadClick}
                  className="min-h-[42px] px-4 rounded-xl bg-[#146c43] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download Verified Android APK</span>
                </a>
                {apkSha256 && (
                  <p className="font-mono text-[10px] break-all text-[#425749] dark:text-[#9fc3ad]">
                    SHA-256: {apkSha256}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="min-h-[44px] w-full rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-semibold"
            >
              {lang === 'te' ? 'సరే, అర్థమైంది' : 'Got It'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
