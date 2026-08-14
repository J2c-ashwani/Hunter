# DATABASE ARCHITECTURE & RELIABILITY AUDIT

**System:** Resilient-Pasteur / Autonomous Real Cash Capture Engine  
**Corpus / Repository:** `J2c-ashwani/Hunter`  
**Audit Timestamp:** 2026-08-14T13:55:00+05:30  
**Auditor Classification:** Independent Release Certification Authority (Zero-Trust)

---

## 1. Database Architecture & Split-State Finding

### Critical Architecture Defect (Finding P0-05):
1. **Application Code Binding:**
   - All worker and engine code (`src/lib/engine/ledger.ts`, `src/lib/workers/discovery.ts`, `src/lib/workers/execution.ts`, `src/lib/workers/payout-monitor.ts`) exclusively calls `getDb()` from `src/lib/db/index.ts`.
   - `getDb()` initializes a local SQLite file via `better-sqlite3`.
   - On Vercel Serverless, `DB_DIR` resolves to `/tmp/resilient_pasteur.db`. On local/Render VM, it resolves to `./data/resilient_pasteur.db`.
2. **PostgreSQL / Supabase Code Separation:**
   - `src/lib/db/pg.ts` provides a `Pool` for PostgreSQL (`DATABASE_URL`), but **no runtime application route or worker uses `pg.ts`**.
   - `scripts/init-supabase.ts` can initialize tables in Supabase, but the application never queries or updates Supabase during normal hunting operations.
3. **Operational Impact:**
   - **Vercel Serverless Isolation:** When deployed on Vercel, `/tmp` is ephemeral. Cold starts and new serverless instances create fresh SQLite databases, losing previous claim and ledger state.
   - **Render Worker Isolation:** The Render background worker writes to its own local SQLite file on Render's container filesystem. The Vercel frontend dashboard cannot see what the Render worker is doing!

**Required Fix:** Refactor database access layer (`src/lib/db/`) to utilize the managed Supabase PostgreSQL connection pooler (`pg.ts`) as the single, authoritative production database shared across Vercel and Render.

---

## 2. Dynamic Migration Defect in SQLite Initializer

### Code Location: `src/lib/db/index.ts` (lines 58–67)

```ts
// Existing Code:
try {
  db.exec("ALTER TABLE opportunities ADD COLUMN payout_purpose_code TEXT NOT NULL DEFAULT 'P0802'");
  db.exec("ALTER TABLE opportunities ADD COLUMN external_submission_endpoint TEXT");
  db.exec("ALTER TABLE opportunities ADD COLUMN external_reference TEXT");
  db.exec("ALTER TABLE opportunities ADD COLUMN payout_transaction_id TEXT");
} catch (e) {
  // Column already exists
}
```

### Finding (P1-02):
- When `payout_purpose_code` already exists in `opportunities`, SQLite throws `SqliteError: duplicate column name: payout_purpose_code`.
- Because all 4 `ALTER TABLE` statements are bundled inside a single `try` block, the exception aborts execution of the remaining statements.
- Result: `external_submission_endpoint`, `external_reference`, and `payout_transaction_id` are never added to existing databases, causing runtime SQL failures: `SqliteError: no such column: external_reference`.

**Required Fix:** Isolate each `ALTER TABLE` in its own individual `try/catch` block.

---

## 3. Schema Invariant & Financial Constraint Verification

| Table Name | Primary Key | Key Invariants / Constraints | Index Coverage | Foreign Keys | Zero-Trust Verification |
|---|---|---|---|---|---|
| `owner_profile` | `id` | Single authorized owner (`owner-pasteur-001`) | N/A | None | Verified |
| `opportunities` | `id` | `cash_required = 0.0`, `status IN ('READY', ...)` | `status`, `priority_score`, `category`, `source_domain` | Cascade to `opportunity_evidence`, `opportunity_claims` | Verified |
| `opportunity_evidence` | `id` | `sha256_hash` required, immutable snapshot text | `opportunity_id` | `FOREIGN KEY (opportunity_id) REFERENCES opportunities(id)` | Verified |
| `opportunity_claims` | `id` | `idempotency_key UNIQUE NOT NULL` | `idempotency_key`, `execution_status` | `FOREIGN KEY (opportunity_id) REFERENCES opportunities(id)` | Verified (Prevents duplicate submissions) |
| `financial_ledger` | `id` | Bucket-isolated double-entry recording | `bucket`, `timestamp` | References `claim_id`, `opportunity_id` | Verified (Strict bucket sums) |
| `unmatched_payments` | `id` | Isolated rail deposits awaiting claim match | `payout_transaction_id` | None | Verified |
| `system_settings` | `id` | Singleton record (`settings-global`) | N/A | None | Verified |
| `daily_metrics` | `date` | Unique daily calendar partition (`YYYY-MM-DD`) | `date` (PK) | None | Verified |
| `audit_logs` | `id` | Immutable append-only audit trail | `timestamp DESC` | None | Verified |
| `security_events` | `id` | Append-only security incident log | `timestamp DESC` | None | Verified |
| `source_adapters` | `id` | Status & consecutive failure circuit breaker | None | None | Verified |

---

## 4. SQLite WAL Integrity & Checkpointing Drill

- **Pragma Settings:**
  - `journal_mode = WAL` (Write-Ahead Logging enabled for concurrent reader/writer access).
  - `foreign_keys = ON` (Referential integrity enforced).
- **Crash Recovery Checkpoint:**
  - `QueueResilienceManager.recoverStrandedClaims()` executes `PRAGMA integrity_check` and `PRAGMA wal_checkpoint(TRUNCATE)` on startup.
  - Drill Output: `dbIntegrityStatus: 'ok'`, `walCheckpointed: true`.
