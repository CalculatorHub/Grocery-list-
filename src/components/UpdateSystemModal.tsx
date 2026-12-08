import { ArrowUpCircle, Clock, Download, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import { VersionCheckResult } from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';

interface UpdateSystemModalProps {
  lang: LanguageCode;
  versionInfo: VersionCheckResult | null;
  swUpdateReady: boolean;
  dismissedVersion: string | null;
  isUpdating: boolean;
  onUpdateNow: () => Promise<void>;
  onRemindLater: (version: string) => void;
}

export function UpdateSystemModal({
  lang,
  versionInfo,
  swUpdateReady,
  dismissedVersion,
  isUpdating,
  onUpdateNow,
  onRemindLater,
}: UpdateSystemModalProps) {
  if (!versionInfo) return null;

  const isMandatory = versionInfo.isMandatory;
  const hasServerUpdate = versionInfo.updateAvailable;
  const hasAnyUpdate = isMandatory || hasServerUpdate || swUpdateReady;

  if (!hasAnyUpdate) return null;

  // Non-bypassable Mandatory Security Update Screen
  if (isMandatory) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="mandatory-update-title"
        className="no-print fixed inset-0 z-[100] bg-[#0c1611]/95 backdrop-blur-md flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101c16] border-2 border-[#dc2626] p-6 shadow-2xl flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#fee2e2] text-[#b91c1c] dark:bg-[#421818] dark:text-[#fca5a5] inline-flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#b91c1c] dark:text-[#fca5a5]">
                {lang === 'te' ? 'అత్యవసర భద్రతా అప్‌డేట్' : 'Mandatory Security Update'}
              </p>
              <h2
                id="mandatory-update-title"
                className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]"
              >
                {lang === 'te'
                  ? 'దయచేసి Mana Grocery అప్‌డేట్ చేయండి'
                  : 'Security Update Required'}
              </h2>
            </div>
          </div>

          <div className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] p-3.5 text-sm text-[#7f1d1d] dark:text-[#fecaca] leading-relaxed">
            {versionInfo.mandatoryReason ||
              'This version contains outdated security protocols. Update immediately to protect your grocery lists and account data.'}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#f5f7f5] dark:bg-[#17261e] p-3 border border-[#dce5dd] dark:border-[#24372c]">
              <span className="block text-[#526658] dark:text-[#96ab9c]">Installed Version</span>
              <strong className="font-mono text-sm text-[#b91c1c] dark:text-[#fca5a5]">
                v{versionInfo.installedVersion}
              </strong>
            </div>
            <div className="rounded-xl bg-[#ecfdf3] dark:bg-[#13291d] p-3 border border-[#b9d9c6] dark:border-[#2a593f]">
              <span className="block text-[#526658] dark:text-[#96ab9c]">Required / Latest</span>
              <strong className="font-mono text-sm text-[#146c43] dark:text-[#44c783]">
                v{versionInfo.latestVersion}
              </strong>
            </div>
          </div>

          {(versionInfo.releaseNotesEn || versionInfo.releaseNotesTe) && (
            <div className="text-xs text-[#425749] dark:text-[#b2c7b9] bg-[#f8faf8] dark:bg-[#16241c] rounded-xl p-3 border border-[#dce5dd] dark:border-[#24372c]">
              <p className="font-semibold text-[#142018] dark:text-[#e7efe9] mb-1">
                What’s New in v{versionInfo.latestVersion}:
              </p>
              <p>
                {lang === 'te' && versionInfo.releaseNotesTe
                  ? versionInfo.releaseNotesTe
                  : versionInfo.releaseNotesEn}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onUpdateNow()}
              className="min-h-[48px] w-full px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isUpdating
                  ? 'Updating & Verifying...'
                  : lang === 'te'
                  ? 'ఇప్పుడే అప్‌డేట్ చేయండి (Update Now)'
                  : 'Update Now'}
              </span>
            </button>

            {versionInfo.apkDownloadUrl && (
              <a
                href={versionInfo.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-full px-4 rounded-xl border border-[#b9d9c6] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Android APK / Play Store (v{versionInfo.latestVersion})</span>
              </a>
            )}

            {versionInfo.iosStoreUrl && (
              <a
                href={versionInfo.iosStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] w-full px-4 rounded-xl border border-[#b9d9c6] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>iOS App Store Update (v{versionInfo.latestVersion})</span>
              </a>
            )}
          </div>

          {versionInfo.apkSha256 && (
            <p className="font-mono text-[10px] break-all text-[#526658] dark:text-[#96ab9c] text-center">
              APK SHA-256: {versionInfo.apkSha256}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Optional Update Available Banner / Prompt
  const targetVer = versionInfo.latestVersion;
  if (dismissedVersion === targetVer && !swUpdateReady) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="New Update Available"
      className="no-print rounded-2xl bg-[#ecfdf3] dark:bg-[#13281d] border border-[#86efac] dark:border-[#2a593f] p-4 sm:p-5 flex flex-col gap-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] inline-flex items-center justify-center shrink-0 mt-0.5">
            <ArrowUpCircle className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
              {lang === 'te'
                ? 'కొత్త అప్‌డేట్ అందుబాటులో ఉంది! (New Update Available!)'
                : 'New Update Available!'}
            </h3>
            <p className="text-xs sm:text-sm text-[#425749] dark:text-[#b2c7b9] mt-0.5 leading-relaxed">
              {lang === 'te'
                ? 'మన సరుకులు యాప్ కొత్త వెర్షన్ అందుబాటులో ఉంది. కొత్త ఫీచర్లు మరియు భద్రతా మెరుగుదలల కోసం అప్‌డేట్ చేయండి.'
                : 'A new version of Mana Grocery is available. Please update to enjoy the latest features, security improvements, and bug fixes.'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 mt-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#193023] border border-[#cde6d5] dark:border-[#2a593f] text-[#526658] dark:text-[#96ab9c]">
                Current: v{versionInfo.installedVersion}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] dark:bg-[#1f422f] text-[#146c43] dark:text-[#44c783] font-bold">
                Latest: v{versionInfo.latestVersion}
              </span>
            </div>
            {(versionInfo.releaseNotesEn || versionInfo.releaseNotesTe) && (
              <div className="mt-2 rounded-xl bg-white/80 dark:bg-[#182c21] border border-[#cde6d5] dark:border-[#2a593f] px-3 py-2 text-xs text-[#425749] dark:text-[#b2c7b9]">
                <strong className="text-[#142018] dark:text-[#e7efe9]">What’s New: </strong>
                {lang === 'te' && versionInfo.releaseNotesTe
                  ? versionInfo.releaseNotesTe
                  : versionInfo.releaseNotesEn}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pl-0 sm:pl-13">
        {(swUpdateReady || versionInfo.apkDownloadUrl || !(/android/i.test(navigator.userAgent) && /;\s*wv\)|version\/\d+\.\d+.*chrome\//i.test(navigator.userAgent))) && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void onUpdateNow()}
            className="min-h-[42px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isUpdating
                ? 'Updating...'
                : lang === 'te'
                ? 'ఇప్పుడే అప్‌డేట్ చేయండి (Update Now)'
                : 'Update Now'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onRemindLater(targetVer)}
          className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#182920] border border-[#cde6d5] dark:border-[#2a593f] text-[#142018] dark:text-[#e7efe9] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#f2f8f4]"
        >
          <Clock className="w-4 h-4" aria-hidden="true" />
          <span>{lang === 'te' ? 'తర్వాత గుర్తు చేయండి (Remind Me Later)' : 'Remind Me Later'}</span>
        </button>

        {versionInfo.apkDownloadUrl && (
          <a
            href={versionInfo.apkDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#182920] border border-[#cde6d5] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download Android APK</span>
          </a>
        )}
      </div>
    </div>
  );
}
