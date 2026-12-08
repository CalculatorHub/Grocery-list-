import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const pkgPath = path.join(rootDir, 'package.json');
const versionJsonPath = path.join(rootDir, 'public', 'version.json');

const bumpArg = (process.argv[2] || process.env.VERSION_BUMP || 'patch').toLowerCase();
const bumpType = ['major', 'minor', 'patch'].includes(bumpArg) ? bumpArg : 'patch';

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const existingVersionJson = fs.existsSync(versionJsonPath)
  ? JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'))
  : {};

const currentVersion =
  typeof pkg.version === 'string' && /^\d+\.\d+\.\d+$/.test(pkg.version.trim())
    ? pkg.version.trim()
    : typeof existingVersionJson.version === 'string' &&
        /^\d+\.\d+\.\d+$/.test(existingVersionJson.version.trim())
      ? existingVersionJson.version.trim()
      : '2.1.0';

const parts = currentVersion.split('.').map((n) => parseInt(n, 10) || 0);
let [major, minor, patch] = parts;

if (bumpType === 'major') {
  major += 1;
  minor = 0;
  patch = 0;
} else if (bumpType === 'minor') {
  minor += 1;
  patch = 0;
} else {
  patch += 1;
}

const nextVersion = `${major}.${minor}.${patch}`;
const nextBuildNumber = (Number(existingVersionJson.buildNumber) || 0) + 1;

let commitSha = (process.env.GITHUB_SHA || '').slice(0, 7);
if (!commitSha) {
  try {
    commitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    commitSha = 'local';
  }
}

const nowIso = new Date().toISOString();

pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const nextVersionJson = {
  version: nextVersion,
  latestVersion: nextVersion,
  previousVersion: currentVersion,
  minimumSupportedVersion: existingVersionJson.minimumSupportedVersion || '2.0.0',
  androidApkVersion: existingVersionJson.androidApkVersion || '2.0.1',
  buildNumber: nextBuildNumber,
  commit: commitSha,
  releaseDate: nowIso,
  deploymentStatus: 'deployed',
  releaseNotes:
    process.env.RELEASE_NOTES_EN ||
    existingVersionJson.releaseNotes ||
    `Automated ${bumpType} release v${nextVersion}.`,
  releaseNotesTe:
    process.env.RELEASE_NOTES_TE ||
    existingVersionJson.releaseNotesTe ||
    `ఆటోమేటిక్ అప్‌డేట్ విడుదల v${nextVersion}.`,
  apkDownloadUrl: existingVersionJson.apkDownloadUrl || '',
  updateMessage: `Mana Grocery v${nextVersion} is now available.`,
};

fs.writeFileSync(versionJsonPath, JSON.stringify(nextVersionJson, null, 2) + '\n', 'utf8');
console.log(
  JSON.stringify({
    previousVersion: currentVersion,
    version: nextVersion,
    buildNumber: nextBuildNumber,
    commit: commitSha,
    releaseDate: nowIso,
  })
);
