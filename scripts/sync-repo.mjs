import { execSync } from 'node:child_process';

function run(cmd, { capture = false } = {}) {
  return execSync(cmd, {
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
}

function main() {
  const statusLines = run('git status --porcelain', { capture: true })
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);

  const dirtySource = statusLines.filter((line) => {
    const trimmed = line.trim();
    const filePath = trimmed.replace(/^[^\s]+\s+/, '').trim();
    if (trimmed.startsWith('?? ')) return false;
    if (filePath.startsWith('dev-dist/')) return false;
    return true;
  });

  if (dirtySource.length > 0) {
    console.error('Local uncommitted source changes detected. Commit or stash them before syncing:');
    for (const line of dirtySource) console.error(`  ${line}`);
    process.exit(1);
  }

  const devDistDirty = statusLines.some((line) =>
    line.trim().replace(/^[^\s]+\s+/, '').trim().startsWith('dev-dist/')
  );

  let stashed = false;
  if (devDistDirty) {
    run('git stash push -m "sync-dev-dist" -- dev-dist', { capture: true });
    stashed = true;
  }

  try {
    const beforeHead = run('git rev-parse HEAD', { capture: true }).trim();
    run('git fetch origin main');

    const behindCount = Number(
      run('git rev-list --count HEAD..origin/main', { capture: true }).trim()
    );

    if (behindCount === 0) {
      console.log(`Local main is already up to date with origin/main (${beforeHead.slice(0, 7)}).`);
      return;
    }

    run('git pull --rebase origin main');
    const afterHead = run('git rev-parse HEAD', { capture: true }).trim();
    console.log(
      `Updated local main from ${beforeHead.slice(0, 7)} to ${afterHead.slice(0, 7)} (${behindCount} commit(s)).`
    );

    const pkgChanged = run(`git diff --name-only ${beforeHead}..${afterHead} -- package.json`, {
      capture: true,
    }).trim();

    if (pkgChanged) {
      console.log('package.json changed — installing updated dependencies...');
      run('npm install --no-audit --no-fund --ignore-scripts');
    }
  } finally {
    if (stashed) {
      try {
        run('git stash pop', { capture: true });
      } catch {
        // ignore if stash already applied
      }
    }
  }
}

main();
