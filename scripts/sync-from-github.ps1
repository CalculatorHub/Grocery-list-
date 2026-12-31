$ErrorActionPreference = 'Stop'

Write-Host "Checking local repository status..." -ForegroundColor Cyan

# Check for uncommitted changes to tracked files other than generated dev-dist/
$dirtySource = git status --porcelain | Where-Object {
  $line = $_.Trim()
  $path = ($line -replace '^[^\s]+\s+', '').Trim()
  -not ($path -like 'dev-dist/*' -or $path -eq 'package-lock.json' -or $line -like '?? *')
}

if ($dirtySource) {
  Write-Host "Local uncommitted source changes detected. Please commit or stash them before syncing:" -ForegroundColor Yellow
  $dirtySource | ForEach-Object { Write-Host "  $_" }
  exit 1
}

$stashedDevDist = $false
$devDistDirty = git status --porcelain -- dev-dist
if ($devDistDirty) {
  git stash push -m "sync-dev-dist" -- dev-dist | Out-Null
  $stashedDevDist = $true
}

try {
  $beforeHead = (git rev-parse HEAD).Trim()
  git fetch origin main
  if ($LASTEXITCODE -ne 0) { throw "git fetch origin main failed." }

  $behindCount = [int](git rev-list --count "HEAD..origin/main")
  if ($behindCount -eq 0) {
    Write-Host "Local main is already up to date with origin/main ($($beforeHead.Substring(0, 7)))." -ForegroundColor Green
    exit 0
  }

  git pull --rebase origin main
  if ($LASTEXITCODE -ne 0) { throw "git pull --rebase origin main failed." }

  $afterHead = (git rev-parse HEAD).Trim()
  Write-Host "Updated local main from $($beforeHead.Substring(0, 7)) to $($afterHead.Substring(0, 7)) ($behindCount commit(s)):" -ForegroundColor Green
  git log --oneline "$beforeHead..$afterHead"

  $pkgChanged = git diff --name-only "$beforeHead..$afterHead" -- package.json
  if ($pkgChanged) {
    Write-Host "package.json changed — installing updated dependencies..." -ForegroundColor Cyan
    npm install --no-audit --no-fund --ignore-scripts
  }
}
finally {
  if ($stashedDevDist) {
    git stash pop | Out-Null
  }
}
