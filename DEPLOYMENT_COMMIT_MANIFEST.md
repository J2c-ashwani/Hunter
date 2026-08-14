# DEPLOYMENT COMMIT & INFRASTRUCTURE MANIFEST

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Audited Source Control Provenance

| Property | Audited Value |
|---|---|
| **Git Commit SHA (HEAD)** | `5d6b413` (`5d6b41315998fbf1df3886f7b11d511110023a1a`) |
| **Commit Message** | `feat: complete zero-mock execution overhaul with tripartite ID separation and multi-rail reconciliation` |
| **Commit Author** | `Ashwani Kumar` |
| **Commit Timestamp** | `2026-08-14 07:44:38 +0530` |
| **Active Branch** | `main` (Synchronized with `origin/main`) |
| **Remote Origin URI** | `https://github.com/J2c-ashwani/Hunter.git` |
| **Working Tree Status** | Clean (No uncommitted modifications) |

---

## 2. Cloud Infrastructure & Deployment Manifest

### A. Vercel Production Web Dashboard
- **Production URL:** `https://hunter-eight-ashy.vercel.app`
- **Framework Preset:** `Next.js` (App Router)
- **Runtime:** Node.js 22 (Serverless Functions)
- **Build Command:** `npm run build`
- **Install Command:** `npm ci`
- **Security Headers (`vercel.json`):**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `X-XSS-Protection: 1; mode=block`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

### B. Render Background Worker Service
- **Service Name:** `pasteur-hunter-worker` (`render.yaml`)
- **Type:** `worker` (Headless persistent background service)
- **Runtime:** `node` (Node.js 22-alpine)
- **Region:** `oregon`
- **Plan:** `starter`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm run daemon` (`scripts/worker-daemon.ts`)
- **Auto-Deploy:** `true` (Triggered on push to `main`)

### C. Supabase Managed Database
- **Database Engine:** PostgreSQL 15+
- **Connection Pooler:** Transaction Pooler (Port 6543) / Direct Session (Port 5432)
- **SSL Enforcement:** `DB_SSL=true` (`rejectUnauthorized: false`)
- **Max Connections:** 10–20 pooled connections (`DB_POOL_MAX`)

---

## 3. Deployment Drift & Configuration Discrepancy Analysis

| Configuration Item | Audited Codebase | Deployment Blueprint | Drift Status | Impact |
|---|---|---|---|---|
| **PayPal Environment** | `live` (`.env.local`) | `sandbox` (`render.yaml:27`) | **MISMATCH (Drift)** | Render worker defaults to sandbox if not overridden in Render dashboard |
| **Database Binding** | SQLite (`src/lib/db/index.ts`) | PostgreSQL (`DATABASE_URL`) | **MISMATCH (Drift)** | Application ignores `DATABASE_URL` at runtime and writes to local SQLite |
| **Next.js Listen Host** | `0.0.0.0` (`package.json:9`) | `0.0.0.0` (`Dockerfile:19`) | **MATCH (No Drift)** | Render / Docker port binding verified |
| **Next.js Routes** | 15 App Router Routes | All 15 routes compile cleanly | **MATCH (No Drift)** | Clean Next.js production build |
