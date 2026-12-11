# Security Summary

**Reviewed Files**: 14 (`server.ts`, `index.html`, `public/theme-init.js`, `.env.example`, `.gitignore`, `package.json`, `src/App.tsx`, `src/components/AuthModal.tsx`, `src/components/ResearchPanel.tsx`, `src/components/ValidationView.tsx`, `src/components/RecentHistoryPanel.tsx`, `python_pipeline/app.py`, `python_pipeline/data_loader.py`, `python_pipeline/exporter.py`)
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Exposed Backend Source Route | `server.ts` & `src/components/CodeExplorer.tsx` | 226 | An unauthenticated endpoint served the raw Python pipeline source files and an unused component remained in `src/components/`. | Medium | Fixed | Deleted unused `CodeExplorer.tsx`, removed `/api/python-files`, and added exposed-file blocking for config/source paths. |
| Missing Auth, Password Hashing & Roles | `server.ts`, `src/components/AuthModal.tsx` | 83–385 | Protected user actions, custom CSV uploads, and Deep Research lacked user sign-in, salted password hashing, or role separation. | High | Fixed | Implemented salted `scrypt` + `timingSafeEqual` password verification, signed HMAC Bearer sessions held strictly in React memory, least-privilege `researcher` registration, and one-time first-run Admin setup / `ADMIN_PASSCODE` env override. |
| Missing Admin Route Protection & User Scoping | `server.ts` | 412–530 | No per-owner verification existed for saved runs, Deep Research sessions, or admin diagnostics. | High | Fixed | Added `requireAuth` + `requireAdmin` on `/api/admin/overview`, per-owner checks on `/api/runs/:id` and `/api/research/:id`, and hid Admin UI completely from non-admin users. |
| Missing Rate Limiting & Wildcard/Open CORS | `server.ts` | 183–283 | API routes lacked per-IP rate throttling and explicit cross-origin allowlisting. | Medium | Fixed | Added sliding-window IP rate limiters (`authLimiter`, `discoverLimiter`, `researchLimiter`, `apiGeneralLimiter`) and strict same-origin / `ALLOWED_ORIGINS` CORS enforcement rejecting untrusted origins with `403`. |
| Debug Exposure & Permissive Inline CSP | `server.ts`, `index.html`, `public/theme-init.js` | 15–265 | Express `X-Powered-By` was enabled and `index.html` relied on an inline `<script>` tag. | Low | Fixed | Disabled `x-powered-by`, enforced generic non-stacktrace errors, moved theme setup to `public/theme-init.js`, and enforced `Content-Security-Policy` alongside `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, and HTTPS `HSTS`. |
| Environment Variable Hygiene & Package Currency | `.env.example`, `package.json` | 1–40 | `@google/genai` was one minor version behind and new auth/CORS env vars needed clean documentation. | Low | Fixed | Updated `@google/genai` to `3.9.0` and `@types/node`, verified `bun audit` clean (`0` vulnerabilities), and declared empty secret placeholders in `.env.example`. |
| Input Sanitization, URL Safety & CSV Formulas | `server.ts`, `src/App.tsx`, `ResearchPanel.tsx`, `exporter.py`, `data_loader.py` | Multiple | Control characters, extreme `pchembl_value` numbers, formula-prefixed CSV fields, and unvalidated external URLs needed strict bounds. | Medium | Fixed | Added control-char stripping, `http:`/`https:` URL filtering (`sanitizeHttpUrl` & `isSafeHttpUrl`), `pchembl_value` finite clamping `[0.0, 15.0]`, and `_safe_csv_text` spreadsheet formula neutralization. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `.env.example`, `.gitignore` | `GEMINI_API_KEY` and `ADMIN_PASSCODE` live only in server `process.env`; Python child processes run with a stripped environment excluding secrets; `.env*` is gitignored. |
| Password Storage & Sessions | `server.ts`, `src/components/AuthModal.tsx` | Passwords use random 16-byte salts with `crypto.scryptSync` and constant-time comparison; Bearer tokens are HMAC-SHA256 signed, revocable on logout, and held only in React memory. |
| Authorization & Admin Isolation | `server.ts`, `src/components/AuthModal.tsx` | `/api/admin/overview` enforces `requireAuth` + `requireAdmin`; `/api/runs/*` and `/api/research/*` enforce record ownership; Admin UI renders only for authenticated `admin` accounts. |
| Exposed File & Debug Protection | `server.ts` | Requests to `/.env*`, `/.git*`, `/server.ts`, `/python_pipeline/*`, `/package.json`, `/walkthrough.md`, and `/agent*` return `404`; `x-powered-by` is off and stack traces are suppressed. |
| XSS, Form Sanitization & Exports | `src/App.tsx`, `ResearchPanel.tsx`, `exporter.py` | Safe JSX text rendering (no raw HTML injection), protocol-verified external links, control-character stripping, and formula-escaped CSV exports. |

---

## PoC Verification

### 1. Hidden Admin Route & Non-Admin Access Denial (`/api/admin/overview`)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation / Exposed Admin Route |
| Impact | High |
| Affected File | `server.ts:518-544` |
| Test Scenario | Unauthenticated request and `researcher`-role token request to `GET /api/admin/overview` |

#### How It Was Fixed
Added `requireAuth` and `requireAdmin` middleware verifying the HMAC signature, token revocation list, and `role === 'admin'`, while keeping admin UI components unmounted for non-admin sessions.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/admin/overview` arrives without `Authorization` header | `requireAuth` rejects with `HTTP 401` |
| 2 | Researcher registers via `/api/auth/register` (server forces `role: 'researcher'`) and calls `GET /api/admin/overview` | `requireAdmin` detects `role !== 'admin'` and rejects with `HTTP 403` |
| 3 | Authenticated `admin` calls `GET /api/admin/overview` | Returns sanitized posture status without secrets or password hashes |

#### Conclusion
**Fix Verified** - Only authenticated administrator sessions can read admin overview diagnostics.

---

### 2. Cross-User Resource Isolation (`/api/runs/:id`)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Ownership Check on Saved Runs |
| Impact | High |
| Affected File | `server.ts:446-484` |
| Test Scenario | User B attempts `DELETE /api/runs/:id` on a run owned by User A |

#### How It Was Fixed
Bound every created run record to `req.authUser.id` on the server and enforced `existing.ownerId === req.authUser.id || req.authUser.role === 'admin'` before deletion.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User A creates a saved run via `POST /api/runs` | Server stores `ownerId = User A` |
| 2 | User B sends `DELETE /api/runs/:id` with User B's Bearer token | `existing.ownerId !== User B` triggers `HTTP 403` |

#### Conclusion
**Fix Verified** - Researchers can list and delete only their own saved runs.

---

### 3. Exposed Config/Source File Blocking & Strict CORS (`server.ts`)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Exposed Internal Files & Cross-Origin Access |
| Impact | Medium |
| Affected File | `server.ts:242-305` |
| Test Scenario | `GET /.env`, `GET /server.ts`, `GET /python_pipeline/app.py`, and `GET /api/targets` with `Origin: https://evil.example` |

#### How It Was Fixed
Added early prefix blocking returning `404` for internal config/source paths across both dev and production servers, and rejected untrusted `Origin` headers on `/api/*` with `403`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /.env` or `GET /server.ts` hits the exposed-path middleware | Matches `BLOCKED_PATH_PREFIXES` and returns `404` |
| 2 | `GET /api/targets` arrives with `Origin: https://evil.example` | `buildTrustedOrigins(req)` excludes origin and returns `403` |

#### Conclusion
**Fix Verified** - Sensitive files and untrusted cross-origin requests are blocked before reaching handlers.

---

### 4. Brute-Force Rate Limiting & Password Policy (`server.ts`)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unlimited Login / Registration Attempts |
| Impact | Medium |
| Affected File | `server.ts:199-239, 360-420` |
| Test Scenario | Repeated invalid login attempts against `POST /api/auth/login` |

#### How It Was Fixed
Applied `authLimiter` (15 requests / 15 minutes per IP) returning `429` with `Retry-After` and constant-time `scrypt` verification.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1–15 fail `verifyPassword` cleanly | Returns generic `HTTP 401` |
| 2 | Request 16 hits `bucket.count > maxRequests` | Returns `HTTP 429` with `Retry-After` header |

#### Conclusion
**Fix Verified** - Automated credential stuffing is rate-limited and password verification runs in constant time.
