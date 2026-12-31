# Cross-Platform AI Development & Git Sync Guide

This repository is developed across **Antigravity (local Windows)**, **Google AI Studio (cloud `.run.app` preview)**, **Claude / ChatGPT**, and deployed to **Vercel (production)**.

## 1. Sync Before Starting Work
Before making changes on any platform, sync with `origin/main`:
```bash
npm run sync
```
(`scripts/sync-repo.mjs` safely stashes generated `dev-dist/` files, runs `git fetch origin main` + `git pull --rebase origin main`, and installs dependencies if `package.json` changed.)

## 2. Auto-Push After Completed Changes
1. Verify TypeScript & build:
   ```bash
   npm run lint && npm run build
   ```
2. Stage **only** files related to your change (never `.env*`, `node_modules/`, `package-lock.json`, `dev-dist/` build output, or secrets).
3. Commit with a clear message and push directly to `origin main`:
   ```bash
   git pull --rebase origin main
   git push origin main
   ```

## 3. Cross-Platform Runtime Rules (Antigravity + AI Studio + Vercel)
- **KV / Storage (`server/kv.ts`, `server/store.ts`):** `getKvConfig()` validates `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` as a public `https://` URL and falls back cleanly to `local-disk` when unset or invalid (e.g. AI Studio / local dev), while using `vercel-kv` in production when configured.
- **Firebase (`src/firebase.ts`):** Reads `VITE_FIREBASE_API_KEY` from environment variables and safely skips initialization when unset so the UI never crashes on startup. Never commit `AIza...` API keys to tracked files.
- **Iframe & Security Headers (`server/createApp.ts`, `vercel.json`):** `server/createApp.ts` allows AI Studio preview framing (`*.run.app` / `cross-site`) while enforcing `X-Frame-Options: DENY` and `frame-ancestors 'none'` on standard & Vercel production routes.
