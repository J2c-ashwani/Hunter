# Database Architecture & Production Migration Plan: SQLite to PostgreSQL

**System**: Resilient-Pasteur (Autonomous Zero-Cash Internet Opportunity Hunter & Cash Capture Agent)  
**Database Dual-Engine**: PostgreSQL in Production (`DATABASE_URL`) with SQLite fallback for offline unit tests.

---

## 1. Executive Summary & Why Dual-Engine

In local development and automated testing (`npm run test`), the zero-dependency SQLite engine provides sub-millisecond in-memory test cycles.  
In production, a single SQLite file cannot safely serve both the **Vercel Web Dashboard** and the **Render 24/7 Background Worker** simultaneously across ephemeral container boundaries.

Therefore, the database layer operates in **Dual-Engine Mode**:
- When `DATABASE_URL` is set $\rightarrow$ Connects via PostgreSQL Connection Pool (`pg` driver with SSL, connection limits, and transaction safety).
- When `DATABASE_URL` is unset $\rightarrow$ Connects via `better-sqlite3` in WAL mode for local developer convenience.

---

## 2. Production PostgreSQL Schema DDL

```sql
-- 1. Opportunities Repository
CREATE TABLE IF NOT EXISTS opportunities (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  source_url TEXT NOT NULL,
  source_domain VARCHAR(128) NOT NULL,
  source_type VARCHAR(128) NOT NULL,
  description TEXT,
  reward_amount NUMERIC(10, 2) NOT NULL,
  reward_currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  net_usd_equivalent NUMERIC(10, 2) NOT NULL,
  estimated_time_seconds INTEGER NOT NULL,
  cash_required NUMERIC(10, 2) NOT NULL DEFAULT 0.0, -- MUST BE 0.0
  negotiation_required BOOLEAN NOT NULL DEFAULT FALSE,
  purchase_required BOOLEAN NOT NULL DEFAULT FALSE,
  eligibility_status VARCHAR(32) NOT NULL,
  automation_status VARCHAR(32) NOT NULL,
  payout_method VARCHAR(32) NOT NULL,
  payout_purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
  deadline TIMESTAMPTZ,
  urgency VARCHAR(32) NOT NULL DEFAULT 'NORMAL',
  legitimacy_score NUMERIC(5, 2) NOT NULL,
  eligibility_score NUMERIC(5, 2) NOT NULL,
  payout_certainty NUMERIC(5, 2) NOT NULL,
  risk_score NUMERIC(5, 2) NOT NULL,
  expected_net_value NUMERIC(10, 2) NOT NULL,
  money_per_minute NUMERIC(10, 2) NOT NULL,
  priority_score NUMERIC(5, 2) NOT NULL,
  priority_tier VARCHAR(8) NOT NULL,
  status VARCHAR(32) NOT NULL,
  status_reason TEXT,
  human_action_required_reason TEXT,
  human_action_instructions TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_verified_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opp_status ON opportunities(status);
CREATE INDEX IF NOT EXISTS idx_opp_tier ON opportunities(priority_tier, priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_opp_domain ON opportunities(source_domain);

-- 2. Opportunity Claims & Execution Records
CREATE TABLE IF NOT EXISTS opportunity_claims (
  id VARCHAR(64) PRIMARY KEY,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id),
  owner_id VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE NOT NULL,
  execution_mode VARCHAR(16) NOT NULL, -- 'DRY_RUN', 'LIVE'
  execution_status VARCHAR(32) NOT NULL, -- 'EXECUTING', 'SUCCESS', 'FAILED'
  executed_at TIMESTAMPTZ NOT NULL,
  submission_payload JSONB,
  response_evidence JSONB,
  receipt_reference VARCHAR(128),
  error_message TEXT,
  decay_check_passed BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_claim_opp ON opportunity_claims(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_claim_idempotency ON opportunity_claims(idempotency_key);

-- 3. Double-Entry Financial Ledger
CREATE TABLE IF NOT EXISTS financial_ledger (
  id VARCHAR(64) PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_id VARCHAR(64),
  opportunity_id VARCHAR(64) REFERENCES opportunities(id),
  bucket VARCHAR(32) NOT NULL, -- 'PENDING_VALUE', 'RECEIVED_CONFIRMED', etc.
  gross_amount NUMERIC(10, 2) NOT NULL,
  fees NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  net_amount NUMERIC(10, 2) NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  exchange_rate_to_usd NUMERIC(10, 4) NOT NULL DEFAULT 1.0,
  net_usd_equivalent NUMERIC(10, 2) NOT NULL,
  payout_method VARCHAR(32) NOT NULL,
  purpose_code VARCHAR(16) NOT NULL DEFAULT 'P0802',
  transaction_reference VARCHAR(128),
  verified_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_ledger_bucket ON financial_ledger(bucket, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_opp ON financial_ledger(opportunity_id);

-- 4. Daily Analytics & Metrics Tracking
CREATE TABLE IF NOT EXISTS daily_metrics (
  date DATE PRIMARY KEY,
  target_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 100.0,
  cash_captured_today_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  pending_payouts_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  verified_rewards_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  opportunities_found INTEGER NOT NULL DEFAULT 0,
  opportunities_verified INTEGER NOT NULL DEFAULT 0,
  opportunities_eligible INTEGER NOT NULL DEFAULT 0,
  opportunities_executed INTEGER NOT NULL DEFAULT 0,
  successful_claims INTEGER NOT NULL DEFAULT 0,
  autonomous_completed_count INTEGER NOT NULL DEFAULT 0,
  autonomous_completion_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
  failed_claims INTEGER NOT NULL DEFAULT 0,
  scams_rejected INTEGER NOT NULL DEFAULT 0,
  average_money_per_minute NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  hunting_hours_active NUMERIC(5, 2) NOT NULL DEFAULT 24.0,
  paypal_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  bank_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
  platform_cleared_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.0
);

-- 5. Audit Trail & Security Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  worker_name VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  target_id VARCHAR(64),
  actor VARCHAR(32) NOT NULL,
  policy_check_result VARCHAR(16) NOT NULL,
  reason TEXT,
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);

-- 6. System Settings & Operator Controls
CREATE TABLE IF NOT EXISTS system_settings (
  id VARCHAR(32) PRIMARY KEY,
  dry_run_mode BOOLEAN NOT NULL DEFAULT TRUE,
  live_execution_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auto_execution_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  emergency_stop BOOLEAN NOT NULL DEFAULT FALSE,
  daily_benchmark_usd NUMERIC(10, 2) NOT NULL DEFAULT 100.0,
  continuous_hunting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  scan_interval_seconds INTEGER NOT NULL DEFAULT 300,
  auto_execution_p0_only BOOLEAN NOT NULL DEFAULT FALSE,
  max_execution_time_minutes INTEGER NOT NULL DEFAULT 10,
  tier3_ai_model_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 3. Database Backup & Restore Drills

### Automated Backups (Render Managed Postgres)
- Render Starter Postgres provides **automated daily snapshot backups** retained for 7 days.

### Manual On-Demand Backup
Run from your local terminal:
```bash
pg_dump "$DATABASE_URL" --format=custom --file=pasteur_backup_$(date +%Y%m%d_%H%M%S).dump
```

### Emergency Point-In-Time Restore Drill
```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" pasteur_backup_YYYYMMDD_HHMMSS.dump
```
