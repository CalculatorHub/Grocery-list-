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

  if (isMandatory) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="mandatory-update-title"
        className="no-print fixed inset-0 z-[100] bg-black/65 backdrop-blur-xl flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md rounded-[28px] ios-glass-strong border-2 border-[#FF3B30]/60 p-6 shadow-2xl flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-[16px] bg-[#FF3B30]/15 text-[#D70015] dark:text-[#FF453A] inline-flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#D70015] dark:text-[#FF453A]">
                {lang === 'te' ? 'అత్యవసర భద్రతా అప్‌డేట్' : 'Mandatory Security Update'}
              </p>
              <h2
                id="mandatory-update-title"
                className="text-lg font-bold tracking-tight text-[#111827] dark:text-[#F5F5F7]"
              >
                {lang === 'te' ? 'దయచేసి యాప్ అప్‌డేట్ చేయండి' : 'Security Update Required'}
              </h2>
            </div>
          </div>

          <div className="rounded-[16px] bg-[#FF3B30]/12 border border-[#FF3B30]/28 p-3.5 text-sm text-[#111827] dark:text-[#F5F5F7] leading-relaxed">
            {versionInfo.mandatoryReason ||
              (lang === 'te'
                ? 'మీ ఖాతా మరియు సరుకుల జాబితాల భద్రత కోసం దయచేసి వెంటనే అప్‌డేట్ చేయండి.'
                : 'Update immediately to keep your grocery lists and account protected.')}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-[16px] ios-glass p-3">
              <span className="block text-[#5A6070] dark:text-[#A1A7B5]">
                {lang === 'te' ? 'ప్రస్తుత వెర్షన్' : 'Installed Version'}
              </span>
              <strong className="font-mono text-sm text-[#D70015] dark:text-[#FF453A]">
                v{versionInfo.installedVersion}
              </strong>
            </div>
            <div className="rounded-[16px] ios-glass-tint p-3">
              <span className="block text-[#5A6070] dark:text-[#A1A7B5]">
                {lang === 'te' ? 'కొత్త వెర్షన్' : 'Latest Version'}
              </span>
              <strong className="font-mono text-sm text-[#005EC4] dark:text-[#5CB0FF]">
                v{versionInfo.latestVersion}
              </strong>
            </div>
          </div>

          {(versionInfo.releaseNotesEn || versionInfo.releaseNotesTe) && (
            <div className="text-xs text-[#5A6070] dark:text-[#A1A7B5] ios-glass rounded-[16px] p-3">
              <p className="font-semibold text-[#111827] dark:text-[#F5F5F7] mb-1">
                {lang === 'te'
                  ? `v${versionInfo.latestVersion} లో కొత్తవి:`
                  : `What’s New in v${versionInfo.latestVersion}:`}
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
              className="min-h-[48px] w-full px-4 rounded-full ios-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isUpdating
                  ? lang === 'te'
                    ? 'అప్‌డేట్ అవుతోంది...'
                    : 'Updating...'
                  : lang === 'te'
                  ? 'ఇప్పుడే అప్‌డేట్ చేయండి'
                  : 'Update Now'}
              </span>
            </button>

            {versionInfo.apkDownloadUrl && (
              <a
                href={versionInfo.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] w-full px-4 rounded-full ios-btn-glass text-[#005EC4] dark:text-[#5CB0FF] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Android APK (v{versionInfo.latestVersion})</span>
              </a>
            )}

            {versionInfo.iosStoreUrl && (
              <a
                href={versionInfo.iosStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] w-full px-4 rounded-full ios-btn-glass text-[#005EC4] dark:text-[#5CB0FF] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>iOS App Store (v{versionInfo.latestVersion})</span>
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  const targetVer = versionInfo.latestVersion;
  if (dismissedVersion === targetVer && !swUpdateReady) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={lang === 'te' ? 'కొత్త అప్‌డేట్ అందుబాటులో ఉంది' : 'New Update Available'}
      className="no-print rounded-[24px] ios-glass-tint p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-[14px] ios-btn-primary text-white inline-flex items-center justify-center shrink-0 mt-0.5">
          <ArrowUpCircle className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-base font-bold text-[#111827] dark:text-[#F5F5F7]">
            {lang === 'te' ? 'కొత్త అప్‌డేట్ అందుబాటులో ఉంది!' : 'New Update Available!'}
          </h3>
          <p className="text-xs sm:text-sm text-[#5A6070] dark:text-[#A1A7B5] mt-0.5 leading-relaxed">
            {lang === 'te'
              ? 'కొత్త ఫీచర్లు మరియు భద్రతా మెరుగుదలల కోసం అప్‌డేట్ చేయండి.'
              : 'A new version of Mana Grocery is available with improvements.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-full ios-glass text-[#5A6070] dark:text-[#A1A7B5]">
              v{versionInfo.installedVersion}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#FF9500] text-white font-bold">
              v{versionInfo.latestVersion}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {(swUpdateReady ||
          versionInfo.apkDownloadUrl ||
          !(/android/i.test(navigator.userAgent) && /;\s*wv\)|version\/\d+\.\d+.*chrome\//i.test(navigator.userAgent))) && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void onUpdateNow()}
            className="min-h-[42px] px-4 rounded-full ios-btn-primary text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isUpdating
                ? lang === 'te'
                  ? 'అప్‌డేట్ అవుతోంది...'
                  : 'Updating...'
                : lang === 'te'
                ? 'ఇప్పుడే అప్‌డేట్ చేయండి'
                : 'Update Now'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onRemindLater(targetVer)}
          className="min-h-[42px] px-4 rounded-full ios-btn-glass text-[#111827] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <Clock className="w-4 h-4" aria-hidden="true" />
          <span>{lang === 'te' ? 'తర్వాత గుర్తు చేయండి' : 'Remind Me Later'}</span>
        </button>

        {versionInfo.apkDownloadUrl && (
          <a
            href={versionInfo.apkDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-full ios-btn-glass text-[#005EC4] dark:text-[#5CB0FF] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Android APK</span>
          </a>
        )}
      </div>
    </div>
  );
}
