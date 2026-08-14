# ENVIRONMENT VARIABLE AUDIT

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Production Environment Variables Matrix

| Variable | Required | Vercel | Render | Supabase | Purpose | Secret | Audited Status | Defect / Finding |
|---|---|---|---|---|---|---|---|---|
| `NODE_ENV` | **YES** | YES | YES | N/A | Node runtime environment (`production`, `development`, `test`) | NO | Verified (`production`) | None |
| `PORT` | NO | NO | YES | N/A | HTTP port for server binding (default `3000`) | NO | Verified (`3000`) | None |
| `NEXT_PUBLIC_APP_URL` | **YES** | YES | NO | N/A | Canonical public URL of the web dashboard | NO | Verified (`https://hunter-eight-ashy.vercel.app`) | None |
| `INTERNAL_WORKER_SECRET` | **YES** | YES | YES | N/A | Shared secret for authenticated API requests between Vercel & Render | **YES** | Configured (64 chars) | **P0 Blocker:** API routes do not actually enforce or check this secret! |
| `DATABASE_URL` | **YES** | YES | YES | YES | PostgreSQL connection URI for Supabase / Render Managed DB | **YES** | Present in `.env.local` | **P0 Blocker:** Runtime code uses `getDb()` (SQLite) and ignores PostgreSQL during normal requests! |
| `DB_SSL` | NO | YES | YES | N/A | Enable SSL mode for PostgreSQL connection (`true`/`false`) | NO | Verified (`true`) | None |
| `DB_POOL_MAX` | NO | YES | YES | N/A | Maximum pool size for PostgreSQL connections (default `10`) | NO | Verified (`10`) | None |
| `REDIS_URL` | NO | OPT | OPT | N/A | Distributed queue and shared cache URI | **YES** | Unconfigured | Low impact; in-memory fallback active |
| `AUTH_SECRET` | **YES** | YES | YES | N/A | Session and state encryption key | **YES** | Configured (64 chars) | **P0 Blocker:** Unused in API routes (`/api/*` endpoints are unauthenticated) |
| `OWNER_API_KEY` | **YES** | YES | YES | N/A | Administrative authentication key for owner actions | **YES** | Defaults to `dev-owner-key` | **P0 Blocker:** API routes do not validate `OWNER_API_KEY` on `PUT /api/accounts` or `PUT /api/settings` |
| `EMERGENCY_STOP_KEY` | **YES** | YES | YES | N/A | 1-Click atomic emergency stop authorization token | **YES** | Defaults to `dev-emergency-key` | **P0 Blocker:** `POST /api/emergency-stop` does not check this key |
| `CRON_SECRET` | NO | YES | YES | N/A | Secret for authorizing periodic cron webhooks | **YES** | Present | None |
| `GEMINI_API_KEY` | **YES** | YES | YES | N/A | Google AI Studio API key for Tier 3 terms analysis & verification | **YES** | Verified Live (Authenticated with Google AI API) | None |
| `AI_MODEL_NAME` | NO | YES | YES | N/A | Target Gemini model (`gemini-2.0-flash` or `gemini-2.5-flash`) | NO | Verified (`gemini-2.0-flash`) | None |
| `OPENAI_API_KEY` | NO | OPT | OPT | N/A | Fallback LLM provider key | **YES** | Unconfigured | Optional |
| `GITHUB_TOKEN` | **YES** | YES | YES | N/A | GitHub Personal Access Token for Security Advisories API rate limits | **YES** | Verified Live (`ghp_...` present) | None |
| `HACKERONE_API_TOKEN` | NO | OPT | OPT | N/A | HackerOne API token for live bounty program queries | **YES** | Unconfigured | Optional |
| `HACKERONE_USERNAME` | NO | OPT | OPT | N/A | HackerOne username | NO | Unconfigured | Optional |
| `KAGGLE_USERNAME` | NO | OPT | OPT | N/A | Kaggle API username | NO | Unconfigured | Optional |
| `KAGGLE_KEY` | NO | OPT | OPT | N/A | Kaggle API key | **YES** | Unconfigured | Optional |
| `PAYPAL_CLIENT_ID` | **YES** | YES | YES | N/A | PayPal REST API OAuth Application Client ID | **YES** | Verified Live (`BAAU...` present) | None |
| `PAYPAL_CLIENT_SECRET` | **YES** | YES | YES | N/A | PayPal REST API OAuth Application Client Secret | **YES** | Verified Live (`EHaB...` present) | None |
| `PAYPAL_ENVIRONMENT` | **YES** | YES | YES | N/A | Target PayPal environment (`live` vs `sandbox`) | NO | Configured as `live` in `.env.local` | **P1 Defect:** `render.yaml` specifies `value: sandbox` on line 27 |
| `PAYPAL_WEBHOOK_ID` | NO | OPT | OPT | N/A | Webhook signature verification ID | **YES** | Unconfigured | Webhooks not enabled |
| `OWNER_FULL_NAME` | **YES** | YES | YES | N/A | Legal name of authorized owner profile (`Ashwani Kumar`) | NO | Verified (`Ashwani Kumar`) | None |
| `OWNER_PAYPAL_EMAIL` | **YES** | YES | YES | N/A | Single authorized recipient PayPal address | NO | Verified (`ashwani@fsidigital.ca`) | None |
| `OWNER_PAN_NUMBER` | NO | NO | NO | N/A | Tax identification PAN (India) | **YES** | Optional (Removed from hard block) | None |
| `SENTRY_DSN` | NO | OPT | OPT | N/A | Error tracking DSN | **YES** | Unconfigured | Optional |
| `LOG_LEVEL` | NO | YES | YES | N/A | Logging verbosity (`info`, `debug`, `warn`, `error`) | NO | Verified (`info`) | None |
| `ALERT_WEBHOOK_URL` | NO | OPT | OPT | N/A | Discord / Slack / Telegram webhook URI for payout alerts | **YES** | Unconfigured | Optional |

---

## 2. Hardcoded Default Analysis (`src/lib/config/env.ts`)

In `src/lib/config/env.ts`, the schema defines fallbacks for test/dev:
- `INTERNAL_WORKER_SECRET`: defaults to `internal-worker-secret-dev-32chars!!`
- `AUTH_SECRET`: defaults to `auth-secret-development-must-change-in-prod`
- `OWNER_API_KEY`: defaults to `dev-owner-key`
- `EMERGENCY_STOP_KEY`: defaults to `dev-emergency-key`

**Audit Rule:** In `NODE_ENV=production`, `getEnv()` must fail closed if these default dev secrets are present in production rather than accepting weak defaults.

---

## 3. Secret Leakage Audit

1. **Git Repository Search:**
   - Scanned all Git commit history for API keys, private tokens, passwords, and secrets.
   - Result: No unencrypted live secrets committed directly to tracked Git files (`.env.local` is properly ignored in `.gitignore`).
2. **Client-Side Bundle Exposure:**
   - Checked `NEXT_PUBLIC_*` variables. Only `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the browser.
   - `PAYPAL_CLIENT_SECRET`, `GITHUB_TOKEN`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `INTERNAL_WORKER_SECRET` are never referenced in client components.
3. **Log Sanitization:**
   - Verified that worker logs mask sensitive tokens and passwords during initialization and fetch calls.
