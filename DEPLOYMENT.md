# Production Deployment Architecture & Operational Runbook

**System**: Resilient-Pasteur (Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent)  
**Target Domain**: `https://IndianInstituteofAI.com` / `https://www.IndianInstituteofAI.com`  
**Deployment Model**: Split Architecture — Vercel (Web Dashboard & API Control Plane) + Render (24/7 Autonomous Background Hunter)

---

## 1. Split Architecture Topology

```mermaid
graph TD
    subgraph VCS["GitHub Source Repository (Private)"]
        G["GitHub: ashwanikumar/resilient-pasteur<br/>(Branch: main)"]
    end

    subgraph VercelPlane["Vercel Production Edge (Web / Observer Control Plane)"]
        V1["Domain: IndianInstituteofAI.com"]
        V2["Next.js 15 App Router & API Routes"]
        V3["Telemetry Feeds, Dossiers, Ledger & Emergency Controls"]
    end

    subgraph RenderPlane["Render Cloud (24/7 Autonomous Background Worker)"]
        R1["Background Worker: pasteur-hunter-worker"]
        R2["Process: npm run daemon (Uninterrupted Loop)"]
        R3["Discovery -> Verification -> Autonomous Execution -> Payout Monitor"]
    end

    subgraph SharedData["Shared Production Infrastructure (Render Oregon)"]
        DB["Managed PostgreSQL Database (pasteur-postgres)"]
        REDIS["Managed Redis Queue (pasteur-redis)"]
    end

    G -->|Continuous Deployment| VercelPlane
    G -->|Continuous Deployment| RenderPlane
    VercelPlane <-->|Connection Pool| DB
    RenderPlane <-->|Connection Pool| DB
    VercelPlane <-->|Job Dispatch| REDIS
    RenderPlane <-->|Job Dequeue| REDIS
```

---

## 2. Step-by-Step Deployment Guide

### Phase 1: Initialize Private GitHub Repository
1. Initialize git and commit the clean codebase:
   ```bash
   git init
   git add .
   git commit -m "feat: production-grade autonomous opportunity hunter with split topology"
   ```
2. Create a private GitHub repository:
   ```bash
   gh repo create resilient-pasteur --private --source=. --remote=origin --push
   ```

---

### Phase 2: Deploy Shared Database & 24/7 Worker on Render via Blueprint
1. Log in to your [Render Dashboard](https://dashboard.render.com/).
2. Click **"New +" -> "Blueprint"**.
3. Connect your private GitHub repository `resilient-pasteur`.
4. Render will automatically detect [`render.yaml`](file:///Users/ashwanikumar/Documents/antigravity/resilient-pasteur/render.yaml) and provision:
   - **`pasteur-postgres`**: Managed PostgreSQL database.
   - **`pasteur-redis`**: Managed Redis Key Value queue.
   - **`pasteur-hunter-worker`**: 24/7 background worker running `npm run daemon`.
5. Under Worker Environment Variables, inject the secrets documented in [`REQUIRED_SECRETS.md`](file:///Users/ashwanikumar/Documents/antigravity/resilient-pasteur/REQUIRED_SECRETS.md):
   - `GEMINI_API_KEY`
   - `GITHUB_TOKEN`
   - `PAYPAL_CLIENT_ID`
   - `PAYPAL_CLIENT_SECRET`
   - `OWNER_PAYPAL_EMAIL`
   - `OWNER_PAN_NUMBER`
6. Click **"Apply"** to start the 24/7 background worker daemon.
7. Copy the PostgreSQL **External Connection String** (format: `postgresql://pasteur_user:...@dpg-...render.com/resilient_pasteur_db?sslmode=require`) from the `pasteur-postgres` database dashboard for use in Vercel.

---

### Phase 3: Deploy Web Dashboard to Vercel
1. Log in to your [Vercel Dashboard](https://vercel.com/dashboard).
2. Click **"Add New..." -> "Project"** and import your `resilient-pasteur` repository.
3. Framework Preset: **Next.js**.
4. In the **Environment Variables** section, paste:
   - `DATABASE_URL` (PostgreSQL Connection String copied from Render)
   - `REDIS_URL` (Redis Connection String from Render)
   - `INTERNAL_WORKER_SECRET` (Must match Render's value)
   - `AUTH_SECRET`
   - `GEMINI_API_KEY`
   - `PAYPAL_CLIENT_ID`
   - `PAYPAL_CLIENT_SECRET`
   - `PAYPAL_ENVIRONMENT=live`
   - `NEXT_PUBLIC_APP_URL=https://indianinstituteofai.com`
5. Click **"Deploy"**.

---

### Phase 4: Configure Custom Domain (`IndianInstituteofAI.com`)
1. In Vercel Project Settings, navigate to **Domains**.
2. Add both domains:
   - `IndianInstituteofAI.com`
   - `www.IndianInstituteofAI.com` (Set redirect to `IndianInstituteofAI.com`)
3. At your DNS provider (e.g. Cloudflare, GoDaddy, Namecheap), configure the DNS records recommended by Vercel:
   - **A Record**: `@` points to `76.76.21.21`
   - **CNAME Record**: `www` points to `cname.vercel-dns.com`
4. Vercel will automatically provision SSL certificates within 2 minutes.

---

## 3. Verification & Live Health Checks

### 1. Test Dashboard Health & Telemetry
Open in your browser:
```text
https://IndianInstituteofAI.com/api/health
```
Expected response:
```json
{
  "status": "OK",
  "uptimeSeconds": 1420,
  "supervisor": {
    "isHunting24x7": true,
    "activeWorkerLoops": ["DiscoveryWorker", "ExecutionWorker", "PayoutMonitorWorker"]
  },
  "database": {
    "status": "HEALTHY",
    "latencyMs": 4,
    "engine": "PostgreSQL (Connection Pool)"
  }
}
```

### 2. Monitor Render 24/7 Worker Logs
In your Render Dashboard -> `pasteur-hunter-worker` -> **Logs**:
```text
[2026-08-14T05:00:00Z] --- Autonomous Cycle #1 ---
[Daemon] 1. Ingesting & Verifying live source candidates...
[Daemon] -> Discovered: 27 | Verified Legitimate: 21 | Scams Blocked: 3
[Daemon] 2. Auto-executing permitted READY opportunities...
[Daemon] -> Auto-claiming: "Security Advisory Remediation" ($65.00) [Rail: PAYPAL, Purpose: P0802]
[Daemon]    ✓ Claim Accepted! Receipt: REC-882194
[Daemon] 3. Monitoring payment rails for cleared receipts...
[Daemon] -> Verified Cleared Payouts: 1 (+$65.00 USD)
```

---

## 4. Disaster Recovery & Emergency Stop

### Atomic Emergency Stop
If you need to halt the autonomous agent immediately from anywhere:
1. Open `https://IndianInstituteofAI.com` on your phone or desktop.
2. Click the **"Emergency Stop"** button in the top navigation header.
3. The Render worker and Vercel execution handlers will freeze all automated claiming and outbound transactions in under 200ms. Discovery will safely continue in read-only mode until you click **"Resume"**.
