# 🦅 Hunter (Resilient Pasteur)

> **Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent**  
> *Production-Grade 24/7 Cloud Worker + Real-Time Observer Dashboard*

[![Build Status](https://img.shields.io/badge/Build-Passing-emerald)](https://github.com/J2c-ashwani/Hunter)
[![Test Suite](https://img.shields.io/badge/Tests-32%2F32%20Passing-brightgreen)](https://github.com/J2c-ashwani/Hunter)
[![Security Standard](https://img.shields.io/badge/Security-Zero--Trust%20SSRF%20%2B%20%240%20Hard%20Policy-blue)](https://github.com/J2c-ashwani/Hunter)
[![Deployment](https://img.shields.io/badge/Deployment-Vercel%20%2B%20Render-purple)](https://github.com/J2c-ashwani/Hunter)

---

## 📖 Overview

**Hunter** is an autonomous AI agent designed to continuously search the internet 24/7 for legitimate, publicly available, zero-cash, low-friction opportunities where the owner can obtain real monetary value or a directly redeemable reward without negotiation, sales, investment, or long-duration work.

Under normal operations, Hunter runs in **Autonomous-First Mode (Zero-Touch)**:  
`Discover -> Verify Terms & $0 Cost -> Check Automation Allowed -> Autonomous Claim Execution -> Multi-Rail Payout Reconciliation -> Double-Entry Ledger Recording`

---

## 🏛️ Split Production Architecture

```text
GitHub (J2c-ashwani/Hunter)
  │
  ├──► VERCEL (Web Dashboard & API Control Plane)
  │      └── Production Domain: https://IndianInstituteofAI.com
  │      └── Next.js 15 App Router, Real-time SSE Telemetry, Audit Logs & Emergency Controls
  │
  ├──► RENDER (24/7 Autonomous Background Hunter)
  │      └── Background Worker: npm run daemon (Continuous Uninterrupted Loop)
  │      └── Discovery -> Verification -> Auto-Execution -> Payout Monitor
  │
  └──► SHARED CLOUD PERSISTENCE (Render Oregon)
         ├── Managed PostgreSQL (Shared State: Opportunities, Ledger, Claims, Metrics)
         └── Managed Redis Queue (Distributed Job Queues & State Locks)
```

---

## 🛡️ Core Security Guarantees

1. **Strict $0-Cash Hard Policy**: Zero spending authority. The agent cannot subscribe, purchase, deposit, or wire funds. Any opportunity with `CASH_REQUIRED > 0` is instantly rejected.
2. **SSRF Web Perimeter Shield**: Blocks loopback (`127.0.0.0/8`), cloud metadata (`169.254.169.254`, `metadata.google.internal`), and RFC1918 private subnets.
3. **Prompt Injection Fortress**: Untrusted external HTML is sanitized in DOM sandboxes before processing.
4. **Dynamic RBI Purpose Codes**: Maps inward foreign remittances to official Reserve Bank of India purpose codes:
   - `P1505`: Legal Settlements / Restitution / Unclaimed Funds
   - `P1107`: Contest Prizes & Scientific/Algorithmic Challenge Awards
   - `P0802`: Software Bug Bounties & Vulnerability Remediation
   - `P0803`: Micro-Tasks & Data Quality Evaluation
   - `P1306`: Lawful Platform Rebates & Promotional Credits
5. **1-Click Atomic Emergency Stop**: Instant killswitch freezing all automated claiming in <200ms.

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Run automated test suite (32 unit & integration tests)
npm run test

# 3. Start local development server
npm run dev
# Open http://localhost:3000

# 4. Run 24/7 Autonomous Daemon
npm run daemon
```

---

## ☁️ Deployment Guide

### Deploying to Vercel (Dashboard) + Render (24/7 Worker)

See full step-by-step instructions in [DEPLOYMENT.md](./DEPLOYMENT.md) and required credentials in [REQUIRED_SECRETS.md](./REQUIRED_SECRETS.md).

1. **Deploy to Render via Blueprint**:
   - Go to [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Blueprint**.
   - Connect `https://github.com/J2c-ashwani/Hunter`.
   - Render automatically reads [`render.yaml`](./render.yaml) and provisions the Background Worker, Managed PostgreSQL, and Redis.
2. **Deploy to Vercel**:
   - Import repository into Vercel Dashboard.
   - Inject environment variables from [REQUIRED_SECRETS.md](./REQUIRED_SECRETS.md).
   - Attach custom domain `IndianInstituteofAI.com`.

---

## 📂 Project Structure

```text
├── src/
│   ├── app/                  # 13 Next.js App Router pages and 11 API endpoints
│   ├── components/           # UI components (MetricCards, Dossier, Modals, Ticker)
│   ├── lib/
│   │   ├── adapters/         # Live source adapters (Bounties, Settlements, Rebates, etc.)
│   │   ├── config/           # Environment schema validation (Zod)
│   │   ├── db/               # PostgreSQL & SQLite WAL dual-engine database layer
│   │   ├── engine/           # Scoring, Policy, Verification, Purpose-Code, Ledger engines
│   │   ├── payouts/          # PayPal, Bank ACH/Wire, Platform balance payout rails
│   │   ├── queue/            # Distributed Redis / in-memory queue manager
│   │   └── workers/          # Discovery, Execution, PayoutMonitor, Orchestrator
├── scripts/
│   ├── worker-daemon.ts      # Standalone 24/7 Headless Cloud Supervisor
│   └── live-pilot-run.ts     # Controlled Live Internet Pilot Run CLI
├── tests/                    # 11 comprehensive Vitest test suites (32 tests passing)
├── render.yaml               # Render Infrastructure-as-Code blueprint
├── vercel.json               # Vercel security headers and edge config
├── DEPLOYMENT.md             # Complete step-by-step deployment runbook
├── REQUIRED_SECRETS.md       # Exhaustive credential catalog and setup guide
└── DATABASE_MIGRATION_PLAN.md# PostgreSQL DDL and backup/restore drills
```

---

## 📜 License & Compliance

Proprietary & Confidential. Designed for authorized single-owner autonomous economic operations. All rights reserved.
