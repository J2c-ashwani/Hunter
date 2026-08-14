# SYSTEM COMPONENT INVENTORY

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Complete Component Inventory & Topological Map

| ID | Component Name | Physical Location | Role / Responsibility | Implementation Tech | Runtime / Host | Statefulness |
|---|---|---|---|---|---|---|
| **CMP-01** | Next.js Web Dashboard | `src/app/` | Real-time monitoring, financial ledger visibility, settings, HITL exception queue | Next.js 15.1.7 (React 19, TailwindCSS) | Vercel Serverless / Node 22 | Ephemeral |
| **CMP-02** | 24/7 Worker Supervisor | `src/lib/workers/orchestrator.ts` | Supervised background loop (60s tick) running discovery, auto-execution & payout reconciliation | TypeScript / Node.js Process | Render Worker / VM / PM2 | In-Memory / DB |
| **CMP-03** | Standalone Daemon | `scripts/worker-daemon.ts` | Headless CLI supervisor for persistent server execution | TypeScript (`tsx`) | Docker / Render / VM | Process / DB |
| **CMP-04** | Discovery Worker | `src/lib/workers/discovery.ts` | Polling external source adapters, multi-tier filtering, anti-scam checks, and DB ingestion | TypeScript | In-Process Worker | DB Persisted |
| **CMP-05** | Execution Worker | `src/lib/workers/execution.ts` | Autonomous claim execution, zero-cash validation, idempotency locking, adapter invocation | TypeScript | In-Process Worker | DB Persisted |
| **CMP-06** | Payout Monitor Worker | `src/lib/workers/payout-monitor.ts` | Payment rail polling, transaction reconciliation, tripartite ID verification, ledger recording | TypeScript | In-Process Worker | DB Persisted |
| **CMP-07** | Queue Resilience Manager | `src/lib/workers/queue-resilience.ts` | Recovery of stranded in-flight claims after worker crash or container restart | TypeScript | In-Process Worker | SQLite / DB |
| **CMP-08** | Double-Entry Ledger Engine | `src/lib/engine/ledger.ts` | Strict multi-bucket financial accounting (`DISCOVERED`, `SUBMITTED`, `RECEIVED_CONFIRMED`, `PAYMENT_UNMATCHED`) | TypeScript | Core Engine | DB Persisted |
| **CMP-09** | Hard Policy & Anti-Scam | `src/lib/engine/policy.ts` | Hard $0 investment enforcement, prompt injection detection, advance-fee scam heuristic filtering | TypeScript | Core Engine | Stateless |
| **CMP-10** | Safe HTTP Client (SSRF) | `src/lib/engine/http-client.ts` | Web requests with IP blocklists (loopback, private RFC1918, AWS metadata), size limits & timeouts | TypeScript (`fetch` / AbortController) | Core Engine | Stateless |
| **CMP-11** | Dynamic Purpose Code Engine| `src/lib/engine/purpose-code.ts` | RBI Foreign Exchange export purpose code resolution (`P0802`, `P1007`, `P1505`) for Indian cross-border inflows | TypeScript | Core Engine | Stateless |
| **CMP-12** | Multi-Tier Verification | `src/lib/engine/verification.ts` | Cryptographic evidence hashing (SHA-256), AI terms extraction, legitimacy & certainty scoring | TypeScript | Core Engine | Stateless |
| **CMP-13** | Scoring & Ranking Engine | `src/lib/engine/scoring.ts` | Money-per-Minute ($/min) computation, priority tier assignment (`P0`–`P5`), expected net value | TypeScript | Core Engine | Stateless |
| **CMP-14** | Eligibility Engine | `src/lib/engine/eligibility.ts` | Evaluating owner jurisdiction, language, verified accounts, and tax profiles against opportunity requirements | TypeScript | Core Engine | Stateless |
| **CMP-15** | Emergency Stop Manager | `src/lib/engine/emergency.ts` | 1-Click atomic kill switch halting all discovery, claims, and write operations | TypeScript | Core Engine | DB Persisted |
| **CMP-16** | Empirical Metrics Engine | `src/lib/engine/empirical-metrics.ts` | Real-time calculation of observed funnel statistics, conversion rates, and rail totals from DB | TypeScript | Core Engine | Database |
| **CMP-17** | PayPal Payout Rail | `src/lib/payouts/paypal.ts` | Live PayPal REST API OAuth authentication and transaction reporting reconciliation | TypeScript / REST | External Integration | Stateless |
| **CMP-18** | Bank Transfer Rail | `src/lib/payouts/bank.ts` | Bank ACH / wire transfer settlement reconciliation | TypeScript | Internal Integration | Stateless |
| **CMP-19** | Platform Balance Rail | `src/lib/payouts/platform.ts` | Developer portal credit & digital balance settlement | TypeScript | Internal Integration | Stateless |
| **CMP-20** | Bounty Source Adapter | `src/lib/adapters/bounty.ts` | GitHub Security Advisory bug bounty program discovery and patch submission | TypeScript / GitHub REST | External Adapter | Stateless |
| **CMP-21** | Settlement Source Adapter | `src/lib/adapters/settlement.ts` | FTC / State consumer restitution program discovery and claim filing | TypeScript / HTTP | External Adapter | Stateless |
| **CMP-22** | Rebate Source Adapter | `src/lib/adapters/rebate.ts` | Developer platform zero-spend rebate ingestion | TypeScript / HTTP | External Adapter | Stateless |
| **CMP-23** | MicroTask Source Adapter | `src/lib/adapters/microtask.ts` | Micro-verification public feed ingestion | TypeScript / HTTP | External Adapter | Stateless |
| **CMP-24** | Competition Source Adapter | `src/lib/adapters/competition.ts` | Algorithmic open challenge monitor | TypeScript / Kaggle API | External Adapter | Stateless |
| **CMP-25** | SQLite Database Layer | `src/lib/db/index.ts` | Local WAL-mode database (`better-sqlite3`) targeting `/tmp` or `./data` | better-sqlite3 | Local / Ephemeral VM | File-backed |
| **CMP-26** | PostgreSQL (Supabase) Layer| `src/lib/db/pg.ts` | Enterprise managed relational connection pool for multi-instance production persistence | `pg` Pool (PostgreSQL 15+) | Supabase Cloud | Managed Persistent |
| **CMP-27** | Configuration / Env Manager| `src/lib/config/env.ts` | Zod runtime schema validation of all system secrets and environment variables | Zod / TypeScript | Core Config | In-Memory |

---

## 2. External Service & Network Topology

```mermaid
graph TD
    User([Owner / Browser]) -->|HTTPS| Vercel[Vercel Serverless Frontend]
    Vercel -->|REST API| Endpoints[App Router API Routes]
    
    Render[Render 24/7 Worker Service] -->|Executes Loop| Daemon[Worker Daemon / Orchestrator]
    Daemon --> Discovery[Discovery Worker]
    Daemon --> Execution[Execution Worker]
    Daemon --> PayoutMon[Payout Monitor Worker]
    
    Discovery -->|SSRF Protected HTTP| ExtSources[External Sources: GitHub, FTC, Kaggle, Dev Portals]
    Execution -->|Safe HTTP / API| ExtPlatforms[Official Submission Endpoints]
    PayoutMon -->|OAuth 2.0 / REST| PayPal[Live PayPal Transactions API]
    
    Endpoints -.->|Reads/Writes| LocalSQLite[(Ephemeral SQLite /tmp)]
    Daemon -.->|Reads/Writes| LocalSQLite
    Daemon -.->|Optional Pooler| Supabase[(Supabase Managed PostgreSQL)]
    
    Discovery -->|AI Verification| Gemini[Google AI Studio Gemini 2.0]
```

---

## 3. Storage & Persistence State Inventory

1. **SQLite Database Files:**
   - Production path: `/tmp/resilient_pasteur.db` (Serverless / container default) or `./data/resilient_pasteur.db` (Local repo).
   - Test path: `/tmp/test_resilient_pasteur.db` or `./data/test_resilient_pasteur.db`.
   - Journal Mode: `WAL` (Write-Ahead Logging), `foreign_keys = ON`.
2. **PostgreSQL Database:**
   - Provider: Supabase Cloud / Neon / Render Managed Postgres.
   - Tables: `opportunities`, `opportunity_claims`, `financial_ledger`, `daily_metrics`, `audit_logs`, `system_settings`.
3. **In-Memory Volatile State:**
   - Orchestrator log ring buffer (last 200 telemetry items).
   - PayPal OAuth access token cache (expires in 32400s).
   - Source adapter consecutive failure circuit breakers.
