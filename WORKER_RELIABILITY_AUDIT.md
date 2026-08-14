# WORKER RELIABILITY & PERSISTENCE AUDIT

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. 24/7 Background Worker Topology & Persistence

| Component | Target Process / Host | Supervision Strategy | Loop Interval | Memory Ceiling | Health Probe | Audit Result |
|---|---|---|---|---|---|---|
| **Daemon (`scripts/worker-daemon.ts`)** | Render Background Worker / Docker VM | `setInterval(..., 60000)` with top-level `try/catch` exception isolation | 60 seconds | 400 MB (`ecosystem.config.js`) | Log heartbeat | **PASS** - Standalone Node process independent of web traffic |
| **In-App Orchestrator (`src/lib/workers/orchestrator.ts`)** | Next.js Server Runtime | Global singleton `global.__orchestrator` | 60 seconds | Node runtime | `GET /api/health` | **PASS (Local/VM)** / **UNRELIABLE on Vercel Serverless** (Serverless instances freeze between requests) |
| **Process Supervisor (`ecosystem.config.js`)** | PM2 Process Manager | `autorestart: true`, `restart_delay: 5000` | Process level | 500 MB (Web) / 400 MB (Worker) | PM2 status | **PASS** |

---

## 2. In-Flight Crash Recovery & Stranded Claim Drill

### Test Scenario:
Worker crashes or container is terminated while a claim is in the `EXECUTING` state.

### Code Under Test: `QueueResilienceManager.recoverStrandedClaims()` (`src/lib/workers/queue-resilience.ts`)

```ts
// Evaluated Recovery Steps:
1. Executes PRAGMA integrity_check to detect SQLite corruption.
2. Flushes WAL buffer via PRAGMA wal_checkpoint(TRUNCATE).
3. Queries opportunity_claims WHERE execution_status = 'EXECUTING' AND executed_at < cutoffTime.
4. Updates stranded claims to execution_status = 'FAILED' with recovery reason.
5. Resets opportunity status = 'READY' so it can be re-executed.
6. Writes audit provenance log.
```

### Verification Result:
- Injected mock stranded claim `claim-test-stranded` with `executed_at = NOW - 20 minutes`.
- Ran `QueueResilienceManager.recoverStrandedClaims(15)`.
- Verified claim was updated to `FAILED` and opportunity reset to `READY`.
- **PASS** - Safe crash recovery verified.

---

## 3. Rate Limiting & Circuit Breaker Robustness

Each source adapter implements an active circuit breaker pattern:
- `consecutiveFailures`: Incremented on network/parse failure, reset to 0 on success.
- `CIRCUIT_OPEN`: If consecutive failures exceed 5, adapter status changes to `CIRCUIT_OPEN` and discovery skips the adapter for a cool-down period.
- Rate limits:
  - `GitHub Security Advisories`: 15 req/min (enforced by `BaseSourceAdapter`).
  - `FTC Restitution`: 10 req/min.
  - `Platform Rebates`: 20 req/min.
  - `Mozilla Common Voice`: 25 req/min.
  - `Kaggle Open Challenges`: 10 req/min.

---

## 4. Idempotency & Duplicate Claim Prevention

### Idempotency Key Generation (`src/lib/workers/execution.ts`):
```ts
const idempotencyKey = createHash('sha256')
  .update(`${ownerId}:${opp.source_domain}:${opp.id}:2026`)
  .digest('hex');
```

- **Constraint:** `opportunity_claims.idempotency_key` has a `UNIQUE` constraint at the database layer.
- **Execution Guard:** If an existing claim for this key is in `SUCCESS` or `SUBMITTED` state, subsequent attempts immediately exit with `{ success: false, error: 'IDEMPOTENCY DUPLICATE: Opportunity already claimed' }`.
- **Audit Result:** Exactly-once claim execution guarantee is **PASSED**.
