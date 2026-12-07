import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  KeyRound,
  Lock,
  Megaphone,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  claimAdminPasscode,
  fetchAdminReleases,
  fetchAdminStatus,
  publishAdminRelease,
  unlockAdminConsole,
} from '../services/apiClient';
import { AdminReleasesResponse, ReleaseConfigPayload } from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';

interface AdminReleasePanelProps {
  lang: LanguageCode;
  isLoggedIn: boolean;
  isAdminUser: boolean;
  onAdminElevated: () => Promise<void>;
  onReleasePublished: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminReleasePanel({
  lang,
  isLoggedIn,
  isAdminUser,
  onAdminElevated,
  onReleasePublished,
  onNotify,
}: AdminReleasePanelProps) {
  const [statusLoading, setStatusLoading] = useState(false);
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [busyAuth, setBusyAuth] = useState(false);

  const [adminData, setAdminData] = useState<AdminReleasesResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishNotification, setPublishNotification] = useState(true);

  const [form, setForm] = useState<ReleaseConfigPayload>({
    currentVersion: '2.1.0',
    minSupportedVersion: '2.0.0',
    isMandatory: false,
    mandatoryReason: '',
    releaseNotesEn: '',
    releaseNotesTe: '',
    announcementTitle: '',
    announcementBody: '',
    apkDownloadUrl: '',
    apkSha256: '',
  });

  const loadAdminStatusAndData = useCallback(async () => {
    if (!isLoggedIn) return;
    setStatusLoading(true);
    try {
      const status = await fetchAdminStatus();
      setNeedsFirstRunSetup(status.needsFirstRunSetup);
      if (status.isAdmin || isAdminUser) {
        setLoadingData(true);
        const data = await fetchAdminReleases();
        setAdminData(data);
        setForm({
          currentVersion: data.releaseConfig.currentVersion,
          minSupportedVersion: data.releaseConfig.minSupportedVersion,
          isMandatory: data.releaseConfig.isMandatory,
          mandatoryReason: data.releaseConfig.mandatoryReason || '',
          releaseNotesEn: data.releaseConfig.releaseNotesEn || '',
          releaseNotesTe: data.releaseConfig.releaseNotesTe || '',
          announcementTitle: data.releaseConfig.announcementTitle || '',
          announcementBody: data.releaseConfig.announcementBody || '',
          apkDownloadUrl: data.releaseConfig.apkDownloadUrl || '',
          apkSha256: data.releaseConfig.apkSha256 || '',
        });
      }
    } catch (error) {
      console.error('Failed to load admin console:', error);
    } finally {
      setStatusLoading(false);
      setLoadingData(false);
    }
  }, [isLoggedIn, isAdminUser]);

  useEffect(() => {
    void loadAdminStatusAndData();
  }, [loadAdminStatusAndData]);

  const handlePasscodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusyAuth(true);
    try {
      if (needsFirstRunSetup) {
        await claimAdminPasscode(passcodeInput);
        onNotify('Admin passcode claimed! Admin console unlocked.');
      } else {
        await unlockAdminConsole(passcodeInput);
        onNotify('Admin console unlocked.');
      }
      setPasscodeInput('');
      await onAdminElevated();
      await loadAdminStatusAndData();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to unlock admin console.');
    } finally {
      setBusyAuth(false);
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      await publishAdminRelease({
        ...form,
        publishNotification,
      });
      onNotify(`Release v${form.currentVersion} published!`);
      await loadAdminStatusAndData();
      await onReleasePublished();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Failed to publish release.');
    } finally {
      setPublishing(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="rounded-2xl border border-[#dce5dd] dark:border-[#24372c] p-5 text-center flex flex-col items-center gap-3">
        <Lock className="w-8 h-8 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
        <p className="text-sm font-semibold text-[#142018] dark:text-[#e7efe9]">
          {lang === 'te'
            ? 'అడ్మిన్ వెర్షన్ డాష్‌బోర్డ్ కోసం ముందుగా లాగిన్ అవ్వండి.'
            : 'Please log in on the Account tab to access Admin Version Management.'}
        </p>
      </div>
    );
  }

  if (statusLoading) {
    return (
      <div className="py-8 text-center text-sm text-[#526658] dark:text-[#96ab9c]">
        Checking administrator permissions...
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <form
        onSubmit={(e) => void handlePasscodeSubmit(e)}
        className="rounded-2xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#14221a] p-5 flex flex-col gap-3"
      >
        <div className="flex items-center gap-2 text-[#146c43] dark:text-[#44c783]">
          <KeyRound className="w-5 h-5" aria-hidden="true" />
          <h3 className="text-sm font-bold">
            {needsFirstRunSetup
              ? 'First-Run Admin Setup: Claim Admin Passcode'
              : 'Unlock Admin Release Console'}
          </h3>
        </div>
        <p className="text-xs text-[#526658] dark:text-[#96ab9c] leading-relaxed">
          {needsFirstRunSetup
            ? 'No server ADMIN_PASSCODE is configured yet. Choose a strong admin passcode (min 8 chars, letters + numbers) to claim and protect the Release Dashboard.'
            : 'Enter the server ADMIN_PASSCODE (or log in via OTP using your configured ADMIN_EMAIL) to manage app releases and security updates.'}
        </p>
        <input
          type="password"
          required
          value={passcodeInput}
          onChange={(e) => setPasscodeInput(e.target.value)}
          placeholder={needsFirstRunSetup ? 'Create admin passcode...' : 'Enter admin passcode...'}
          className="min-h-[44px] rounded-xl bg-white dark:bg-[#101c16] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 text-sm text-[#142018] dark:text-[#e7efe9]"
        />
        {authError && <p className="text-xs font-semibold text-[#b42318] dark:text-[#fca5a5]">{authError}</p>}
        <button
          type="submit"
          disabled={busyAuth || !passcodeInput}
          className="min-h-[44px] px-4 rounded-xl bg-[#146c43] text-white text-sm font-semibold disabled:opacity-50"
        >
          {busyAuth
            ? 'Verifying...'
            : needsFirstRunSetup
            ? 'Set Admin Passcode & Unlock'
            : 'Unlock Admin Dashboard'}
        </button>
      </form>
    );
  }

  const totalDevices = adminData?.totalTrackedDevices || 0;
  const versionEntries = Object.entries(adminData?.versionDistribution || {}).sort((a, b) =>
    b[0].localeCompare(a[0])
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Live Version Distribution Telemetry */}
      <div className="rounded-2xl bg-[#f5faf6] dark:bg-[#14231b] border border-[#cde6d5] dark:border-[#244432] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#146c43] dark:text-[#44c783]">
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Version Distribution & User Telemetry</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminStatusAndData()}
            className="text-xs font-semibold text-[#146c43] dark:text-[#44c783] inline-flex items-center gap-1 hover:underline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-white dark:bg-[#101c16] border border-[#dce5dd] dark:border-[#24372c] p-3">
            <span className="text-[11px] text-[#526658] dark:text-[#96ab9c] flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Registered Accounts
            </span>
            <strong className="text-lg font-mono font-bold text-[#142018] dark:text-[#e7efe9]">
              {adminData?.registeredUsersCount ?? 0}
            </strong>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#101c16] border border-[#dce5dd] dark:border-[#24372c] p-3">
            <span className="text-[11px] text-[#526658] dark:text-[#96ab9c]">
              Active Devices Tracked
            </span>
            <strong className="text-lg font-mono font-bold text-[#146c43] dark:text-[#44c783]">
              {totalDevices}
            </strong>
          </div>
        </div>

        {versionEntries.length > 0 ? (
          <div className="flex flex-col gap-2 pt-1">
            {versionEntries.map(([ver, count]) => {
              const pct = totalDevices > 0 ? Math.round((count / totalDevices) * 100) : 0;
              return (
                <div key={ver} className="text-xs">
                  <div className="flex justify-between font-mono mb-1">
                    <span className="font-semibold text-[#142018] dark:text-[#e7efe9]">v{ver}</span>
                    <span className="text-[#526658] dark:text-[#96ab9c]">
                      {count} device{count === 1 ? '' : 's'} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#e2ebe4] dark:bg-[#1d3126] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#146c43] dark:bg-[#2ea066]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
            Device version distribution will appear as clients check in.
          </p>
        )}
      </div>

      {/* Publish New Release Form */}
      <form
        onSubmit={(e) => void handlePublish(e)}
        className="rounded-2xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-3.5"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#142018] dark:text-[#e7efe9]">
          <Rocket className="w-4 h-4 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
          <span>Release & Update Controls</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
            <span>Latest Version (SemVer)</span>
            <input
              type="text"
              required
              pattern="\d+\.\d+\.\d+"
              value={form.currentVersion}
              onChange={(e) => setForm((f) => ({ ...f, currentVersion: e.target.value }))}
              placeholder="2.2.0"
              className="min-h-[40px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 font-mono text-sm text-[#142018] dark:text-[#e7efe9]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
            <span>Minimum Supported Version</span>
            <input
              type="text"
              required
              pattern="\d+\.\d+\.\d+"
              value={form.minSupportedVersion}
              onChange={(e) => setForm((f) => ({ ...f, minSupportedVersion: e.target.value }))}
              placeholder="2.0.0"
              className="min-h-[40px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 font-mono text-sm text-[#142018] dark:text-[#e7efe9]"
            />
          </label>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl bg-[#fef2f2] dark:bg-[#2a1414] border border-[#fecaca] dark:border-[#5b2121] px-3.5 py-2.5 cursor-pointer">
          <span className="flex items-center gap-2 text-xs font-bold text-[#991b1b] dark:text-[#fca5a5]">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Mark as Mandatory Security Update (Blocks Old Versions)</span>
          </span>
          <input
            type="checkbox"
            checked={form.isMandatory}
            onChange={(e) => setForm((f) => ({ ...f, isMandatory: e.target.checked }))}
            className="w-4 h-4 accent-[#b91c1c]"
          />
        </label>

        {form.isMandatory && (
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
            <span>Mandatory Security Update Reason</span>
            <input
              type="text"
              value={form.mandatoryReason}
              onChange={(e) => setForm((f) => ({ ...f, mandatoryReason: e.target.value }))}
              placeholder="Critical session encryption & authentication patch required."
              className="min-h-[40px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-xs text-[#142018] dark:text-[#e7efe9]"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
          <span>Release Notes (English)</span>
          <textarea
            rows={2}
            value={form.releaseNotesEn}
            onChange={(e) => setForm((f) => ({ ...f, releaseNotesEn: e.target.value }))}
            placeholder="Describe new features, bug fixes, and security improvements..."
            className="rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] p-2.5 text-xs text-[#142018] dark:text-[#e7efe9]"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
          <span>Release Notes (Telugu / తెలుగు)</span>
          <textarea
            rows={2}
            value={form.releaseNotesTe}
            onChange={(e) => setForm((f) => ({ ...f, releaseNotesTe: e.target.value }))}
            placeholder="కొత్త ఫీచర్లు మరియు భద్రతా మార్పులు..."
            className="rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] p-2.5 text-xs text-[#142018] dark:text-[#e7efe9]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
            <span>Android APK HTTPS Download Link</span>
            <input
              type="url"
              value={form.apkDownloadUrl}
              onChange={(e) => setForm((f) => ({ ...f, apkDownloadUrl: e.target.value }))}
              placeholder="https://releases.example.com/managrocery.apk"
              className="min-h-[40px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-xs text-[#142018] dark:text-[#e7efe9]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
            <span>APK SHA-256 Signature Checksum</span>
            <input
              type="text"
              value={form.apkSha256}
              onChange={(e) => setForm((f) => ({ ...f, apkSha256: e.target.value }))}
              placeholder="64-character SHA-256 hex"
              className="min-h-[40px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 font-mono text-xs text-[#142018] dark:text-[#e7efe9]"
            />
          </label>
        </div>

        <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 flex flex-col gap-2">
          <span className="text-xs font-bold text-[#142018] dark:text-[#e7efe9] flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5 text-[#146c43] dark:text-[#44c783]" />
            Optional Announcement Broadcast
          </span>
          <input
            type="text"
            value={form.announcementTitle}
            onChange={(e) => setForm((f) => ({ ...f, announcementTitle: e.target.value }))}
            placeholder="Announcement Title (optional)"
            className="min-h-[38px] rounded-lg bg-white dark:bg-[#101c16] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-xs text-[#142018] dark:text-[#e7efe9]"
          />
          <input
            type="text"
            value={form.announcementBody}
            onChange={(e) => setForm((f) => ({ ...f, announcementBody: e.target.value }))}
            placeholder="Announcement Message (optional)"
            className="min-h-[38px] rounded-lg bg-white dark:bg-[#101c16] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-xs text-[#142018] dark:text-[#e7efe9]"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[#142018] dark:text-[#e7efe9] cursor-pointer">
          <input
            type="checkbox"
            checked={publishNotification}
            onChange={(e) => setPublishNotification(e.target.checked)}
            className="w-4 h-4 accent-[#146c43]"
          />
          <span>Publish update notification to all users</span>
        </label>

        <button
          type="submit"
          disabled={publishing}
          className="min-h-[46px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold hover:opacity-95 disabled:opacity-60"
        >
          {publishing ? 'Publishing...' : 'Publish Release & Update Config'}
        </button>
      </form>
    </div>
  );
}
