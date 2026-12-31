# Security Summary

**Reviewed Files**: 17
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated Password Reset & Enumeration | `server/createApp.ts` | 998 | When `SMTP_WEBHOOK_URL` was not configured, `POST /api/auth/forgot-password` returned the live single-use `previewResetLink` directly in the unauthenticated HTTP response and returned different messages for registered vs. unregistered emails. | High | Fixed | Removed `previewResetLink` from unauthenticated responses and returned uniform responses regardless of account existence; reset links remain restricted to authenticated SMTP email delivery or authenticated administrator issuance (`POST /api/admin/users/:userId/reset-password`). |
| Cross-Role Session Cookie & Token Collision | `server/createApp.ts` / `src/services/apiClient.ts` | 100 / 18 | Normal user and administrator authentication shared a single `mg_sid` cookie and single in-memory token, causing opening Admin Access while signed in as a user (or vice versa) to overwrite sessions and trigger `403` role errors. | Medium | Fixed | Split session cookies into `mg_sid` (user) and `mg_admin_sid` (admin) using `res.append('Set-Cookie', ...)` and isolated `inMemoryUserToken` vs. `inMemoryAdminToken` by `/api/admin` route prefix. |
| Expired Admin Session `403` Misclassification | `server/createApp.ts` | 426 | When an administrator session expired or logged out, `requireAdmin` treated the missing session identically to a non-admin role violation, returning `403 Forbidden`, leaving stale cookies, and logging false critical alerts. | Medium | Fixed | Separated missing/expired sessions (`401` + `clearSessionCookie(..., 'admin')`) from non-admin role access attempts (`403` + critical security event). |
| Multi-Hop Proxy & WebView CSRF `403` | `server/createApp.ts` | 617 | Mutating `/api/*` requests behind multi-hop proxies (comma-separated `X-Forwarded-Host` with `:80`/`:443` ports) or Android WebViews that override `X-Requested-With` and omit `Origin` could falsely fail origin comparison with `403 Cross-site request blocked.` | Medium | Fixed | Normalized comma-separated `X-Forwarded-Host`, `Host`, and `APP_URL` candidates (stripping default `:80`/`:443` ports) and added same-host `Referer` fallback when `Origin` is omitted, while keeping cross-site blocks active. |
| Reset Link Host Header Injection | `server/createApp.ts` | 530 | `getRequestOrigin` trusted unvalidated `Host` / multi-value `X-Forwarded-Host` strings when building password reset URLs. | Medium | Fixed | Preferred verified HTTPS `APP_URL` when configured, parsed only the first `X-Forwarded-Host` entry, and enforced strict hostname/port character validation before constructing URLs. |
| SSRF Private IP Range Bypass | `server/security.ts` | 144 | `validateHttpsUrl` only blocked `10.0.0.0/8`, `192.168.0.0/16`, `127.0.0.0/8`, and `::1`, leaving `0.0.0.0/8`, `172.16.0.0/12`, `169.254.0.0/16` (cloud metadata), `.localhost`, and IPv6 `fc00::/7` / `fe80::/10` reachable. | High | Fixed | Extended `validateHttpsUrl` to reject all private, loopback, unspecified, and link-local IPv4/IPv6 ranges and `.localhost` subdomains. |
| Variable-Length Admin Secret Comparison & Outbound Hang | `server/security.ts` / `server/createApp.ts` | 246 / 688 | Fallback admin credential/PIN checks compared buffer lengths before `timingSafeEqual`, and outbound `smtpWebhook` / JWKS `fetch` calls lacked explicit request timeouts; `/api` 404 responses also reflected `req.originalUrl` and Express exposed `X-Powered-By`. | Medium | Fixed | Added SHA-256 constant-time `constantTimeEqual()`, enforced `AbortSignal.timeout(8000)` on outbound webhook and certificate fetches, disabled `x-powered-by`, and replaced the reflected `/api` 404 string with static JSON. |
| Client PII & Token Log Exposure | `src/firebase.ts` / `src/utils/logger.ts` | 52 / 1 | Firestore error logs emitted full personal email addresses in `console.error`, while several components either used raw `console.error` or silently dropped sync failures. | Low | Fixed | Built structured deduplicated `appLogger` stripping emails, bearer tokens, and `mg*` cookies/tokens, and masked personal emails via `redactEmail()` in Firestore diagnostics. |
| Shared List Mutation Validation | `src/services/familySync.ts` | 200 | `updateSharedItemFields` allowed empty strings or malformed numbers on shared grocery edits without filtering, and `updatedAt` timestamps could overwrite original `createdAt` ordering. | Low | Fixed | Enforced strict field allow-lists and range sanitization on `updateSharedItemFields`, validated non-empty invite codes and `auth.currentUser`, and added deterministic `sortSharedItems()` preserving `createdAt`. |
| Vite Host Allowlist `403` & Admin Email Edit Guard | `vite.config.ts` / `server/createApp.ts` | 134 / 2426 | Vite 8 blocked proxied `.run.app` and `.vercel.app` host headers with plain-text `403 Blocked request`, and `PATCH /api/admin/users/:userId` did not check whether a user's updated email collided with the reserved administrator email. | Low | Fixed | Added `.run.app`, `.vercel.app`, `localhost`, and `127.0.0.1` to Vite `server.allowedHosts` and `preview.allowedHosts`, and blocked reserved admin email assignment in `PATCH /api/admin/users/:userId`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Hashing & Credentials | `server/security.ts` | User and stored admin passwords use `bcryptjs` (cost factor 12); admin MFA passkeys use salted `scrypt` and SHA-256 constant-time digest comparison (`constantTimeEqual`); single-use reset tokens and session tokens are HMAC-SHA256 hashed before storage. |
| Session Cookie & Client Storage | `server/createApp.ts`, `src/services/apiClient.ts` | Auth tokens are stored in `HttpOnly`, `SameSite` cookies (`mg_sid` / `mg_admin_sid`) and strictly in JS memory (`inMemoryUserToken` / `inMemoryAdminToken`), never in `localStorage` or `sessionStorage`. |
| Role-Based Access Control (RBAC) | `server/createApp.ts` | Normal registration hardcodes `role: 'user'`, blocks reserved administrator emails (`403`), and isolates `/api/user/lists` strictly to `req.authCtx.user.id`; all `/api/admin/*` routes enforce `requireAdmin` + rate limiting (`10/15m`). |
| Outbound Fetch & Header Hardening | `server/createApp.ts`, `server/security.ts` | `app.disable('x-powered-by')` prevents framework fingerprinting, static JSON 404 prevents URL reflection, and all outbound Google cert and SMTP webhook calls use `AbortSignal.timeout(8000)` paired with SSRF URL validation. |
| Firestore Rules & Family Sync | `firestore.rules`, `src/services/familySync.ts` | Default-deny fallback (`allow read, write: if false;`), verified-email check (`email_verified == true`), strict field schemas (`hasAll`/`hasOnly`), server timestamps, sanitized client field updates, and owner vs. editor update restrictions (`npx eslint firestore.rules` passed cleanly). |
| XSS & Client Diagnostics | `src/`, `src/utils/logger.ts`, `src/components/PWAInstallButton.tsx` | No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `document.write` sinks in application source; `PWAInstallButton` restricts Android APK links to verified HTTPS URLs; `appLogger` redacts emails, credentials, and tokens. |
| Dependency & Runtime Audit | `package.json`, `bun.lock` | `bun audit` verified with zero direct runtime vulnerabilities in application code. |

---

## PoC Verification

### Unauthenticated Password Reset Token Disclosure & Enumeration
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control / Token Disclosure |
| Impact | High |
| Affected File | `server/createApp.ts:998` |
| Test Scenario | `POST /api/auth/forgot-password` with `{ "email": "sita@example.com" }` when `SMTP_WEBHOOK_URL` is unset |

#### How It Was Fixed
Removed unauthenticated reset-link generation and `previewResetLink` serialization when SMTP delivery is unconfigured, and unified response messages regardless of whether the target email exists.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/auth/forgot-password` arrives at `server/createApp.ts:986` | Email normalized and rate-limited |
| 2 | Reaches `if (!smtpConfigured)` check at `server/createApp.ts:1001` | Does not create or return `resetChallenges` token |
| 3 | Returns uniform JSON `{ ok: true, emailDeliveryConfigured: false, emailSent: false, message: ... }` with `previewResetLink === undefined` | **Handled Safely** |

#### Conclusion
**Fix Verified** - An unauthenticated caller can no longer extract a password reset token or enumerate registered user emails via `/api/auth/forgot-password`.

---

### Cross-Role Cookie Isolation & Expired Admin Session Handling
#### Summary
| Field | Value |
|---|---|
| Issue Type | Session Isolation / Improper Access Status Code |
| Impact | Medium |
| Affected File | `server/createApp.ts:100,426` |
| Test Scenario | Sign in as user (`mg_sid`) and admin (`mg_admin_sid`) in the same browser, then test `/api/auth/session`, `/api/admin/dashboard`, and logged-out admin token reuse |

#### How It Was Fixed
Assigned distinct `HttpOnly` cookie names (`mg_sid` vs. `mg_admin_sid`) and separated missing/revoked admin sessions (`401` + cookie clear) from valid non-admin role escalation attempts (`403`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request carries both `Cookie: mg_sid=...; mg_admin_sid=...` to `/api/auth/session` and `/api/admin/dashboard` | `extractRawToken(req, role)` reads each role's cookie independently |
| 2 | User bearer token calls `/api/admin/dashboard` | `session.role !== 'admin'` triggers `403` and logs critical security event |
| 3 | Revoked admin token after `/api/admin/auth/logout` calls `/api/admin/dashboard` | `!session` at `server/createApp.ts:426` clears `mg_admin_sid` and returns `401` |

#### Conclusion
**Fix Verified** - Dual user/admin sessions operate independently without `403` collisions, while revoked/expired admin sessions cleanly return `401`.

---

### Reverse-Proxy / Android WebView CSRF Normalization & Cross-Site Block
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Request Forgery Validation |
| Impact | Medium |
| Affected File | `server/createApp.ts:617` |
| Test Scenario | (A) `POST /api/telemetry/checkin` with `X-Forwarded-Host: managrocerylist.vercel.app:443, proxy.internal`, `Origin: https://managrocerylist.vercel.app`, and `X-Requested-With: com.managrocery.android`; (B) `Origin: https://evil-attacker.example` without `X-Requested-With: ManaGrocery` |

#### How It Was Fixed
Normalized multi-hop `X-Forwarded-Host` lists and `:80`/`:443` default ports, added `APP_URL` and same-host `Referer` support for WebViews, and preserved strict `403` rejection for mismatched origins.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Legitimate proxied WebView request enters `/api` middleware at `server/createApp.ts:612` | `candidateHosts` normalizes `managrocerylist.vercel.app` (port `:443` stripped) |
| 2 | `matchesHost(originHeader)` compares `managrocerylist.vercel.app === managrocerylist.vercel.app` | `sameOrigin` evaluates `true` -> `200 OK` |
| 3 | Attacker request with `Origin: https://evil-attacker.example` reaches line `644` | `requestedWith !== 'ManaGrocery'` and `!sameOrigin` -> `403 Cross-site request blocked.` |

#### Conclusion
**Fix Verified** - Multi-hop cloud proxies and Android WebViews succeed cleanly while genuine cross-site mutation requests remain blocked with `403`.

---

### SSRF Private & Cloud Metadata URL Blocking
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery |
| Impact | High |
| Affected File | `server/security.ts:136` |
| Test Scenario | `PUT /api/admin/releases` with `apkDownloadUrl` set to `https://172.16.0.10/app.apk` and `https://169.254.169.254/latest/meta-data` |

#### How It Was Fixed
Extended IPv4/IPv6 inspection inside `validateHttpsUrl` to reject `0.0.0.0/8`, `10.0.0.0/8`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `.localhost`, `::1`, `fc00::/7`, and `fe80::/10`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin submits `PUT /api/admin/releases` with `https://172.16.0.10/app.apk` | `validateHttpsUrl` parses hostname `172.16.0.10` |
| 2 | IPv4 octet check at `server/security.ts:152` matches `a === 172 && b >= 16 && b <= 31` | Returns `''` |
| 3 | Route handler at `server/createApp.ts:2637` detects rejected URL | Returns `400` without storing URL |

#### Conclusion
**Fix Verified** - Internal network and cloud metadata URLs are rejected across release configuration, user avatars, and webhook URL checks.
